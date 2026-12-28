//! Routes HTTP de l'API, en JSON. Tout le travail git est fait hors de la boucle asynchrone.

use std::collections::HashMap;
use std::sync::Arc;

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, put};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{Value, json};
use tower_http::cors::CorsLayer;

use crate::analysis::{self, areas_touched};
use crate::git;
use crate::graph;
use crate::projects;
use crate::state::{AppState, Snapshot};
use crate::store::{Area, Event, Task, TaskStatus};

type Shared = Arc<AppState>;

pub struct ApiError(StatusCode, String);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "error": self.1 }))).into_response()
    }
}

fn bad(message: impl Into<String>) -> ApiError {
    ApiError(StatusCode::BAD_REQUEST, message.into())
}

fn not_found() -> ApiError {
    ApiError(StatusCode::NOT_FOUND, "Projet inconnu.".into())
}

type ApiResult = Result<Json<Value>, ApiError>;

/// Exécute un calcul bloquant (git, disque) sur un fil dédié.
async fn blocking<F>(work: F) -> ApiResult
where
    F: FnOnce() -> Result<Value, String> + Send + 'static,
{
    match tokio::task::spawn_blocking(work).await {
        Ok(Ok(value)) => Ok(Json(value)),
        Ok(Err(message)) if message == "Projet inconnu." => Err(not_found()),
        Ok(Err(message)) => Err(ApiError(StatusCode::UNPROCESSABLE_ENTITY, message)),
        Err(_) => Err(ApiError(StatusCode::INTERNAL_SERVER_ERROR, "Calcul interrompu.".into())),
    }
}

pub fn router(state: Shared) -> Router {
    Router::new()
        .route("/api/health", get(|| async { Json(json!({ "ok": true })) }))
        .route("/api/discover", get(discover))
        .route("/api/projects", get(list_projects).post(add_project))
        .route("/api/projects/{id}", put(update_project).delete(remove_project))
        .route("/api/projects/{id}/fingerprint", get(fingerprint))
        .route("/api/projects/{id}/overview", get(overview))
        .route("/api/projects/{id}/commits", get(commits))
        .route("/api/projects/{id}/commits/{hash}", get(commit_detail))
        .route("/api/projects/{id}/graph", get(graph_rows))
        .route("/api/projects/{id}/activity", get(activity))
        .route("/api/projects/{id}/stats", get(stats))
        .route("/api/projects/{id}/contributors", get(contributors))
        .route("/api/projects/{id}/branches", get(branches))
        .route("/api/projects/{id}/logs", get(logs))
        .route("/api/projects/{id}/checklist", get(checklist).post(add_task))
        .route("/api/projects/{id}/checklist/import", axum::routing::post(import_checklist))
        .route("/api/projects/{id}/checklist/{task}", put(update_task).delete(remove_task))
        .layer(CorsLayer::permissive())
        .with_state(state)
}

// ---------------------------------------------------------------- projets

async fn list_projects(State(state): State<Shared>) -> ApiResult {
    let projects = state.store.lock().map(|s| s.projects()).unwrap_or_default();
    Ok(Json(json!(projects)))
}

#[derive(Deserialize)]
struct NewProject {
    path: String,
    name: Option<String>,
}

async fn add_project(State(state): State<Shared>, Json(input): Json<NewProject>) -> ApiResult {
    blocking(move || {
        let store = state.store.lock().map_err(|_| "Magasin indisponible.")?;
        let mut projects = store.projects();
        let project = projects::new_project(&input.path, input.name, &projects)?;
        projects.push(project.clone());
        store.save_projects(&projects)?;
        store.append_event(&project.id, &event("watch", "Projet ajouté au suivi", vec![project.path.clone()]));
        Ok(json!(project))
    })
    .await
}

#[derive(Deserialize)]
struct ProjectUpdate {
    name: Option<String>,
    areas: Option<Vec<Area>>,
}

async fn update_project(State(state): State<Shared>, Path(id): Path<String>, Json(input): Json<ProjectUpdate>) -> ApiResult {
    let store = state.store.lock().map_err(|_| bad("Magasin indisponible."))?;
    let mut projects = store.projects();
    let project = projects.iter_mut().find(|p| p.id == id).ok_or_else(not_found)?;
    if let Some(name) = input.name.filter(|n| !n.trim().is_empty()) {
        project.name = name.trim().to_owned();
    }
    if let Some(areas) = input.areas {
        project.areas = areas
            .into_iter()
            .filter(|a| !a.id.trim().is_empty())
            .map(|mut a| {
                a.prefixes = a.prefixes.into_iter().map(|p| p.trim().to_owned()).filter(|p| !p.is_empty()).collect();
                a
            })
            .collect();
    }
    let updated = project.clone();
    store.save_projects(&projects).map_err(bad)?;
    Ok(Json(json!(updated)))
}

async fn remove_project(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    let store = state.store.lock().map_err(|_| bad("Magasin indisponible."))?;
    let mut projects = store.projects();
    let before = projects.len();
    projects.retain(|p| p.id != id);
    if projects.len() == before {
        return Err(not_found());
    }
    store.save_projects(&projects).map_err(bad)?;
    // Seules les données de l'outil sont effacées ; le dépôt n'est jamais touché.
    store.remove_project_data(&id);
    drop(store);
    state.forget(&id);
    Ok(Json(json!({ "removed": id })))
}

#[derive(Deserialize)]
struct DiscoverQuery {
    root: Option<String>,
}

async fn discover(Query(query): Query<DiscoverQuery>) -> ApiResult {
    blocking(move || {
        let root = projects::expand_home(query.root.as_deref().unwrap_or("~"));
        Ok(json!({ "root": root.display().to_string(), "repositories": projects::discover(&root) }))
    })
    .await
}

// ---------------------------------------------------------------- lecture du dépôt

fn snapshot(state: &AppState, id: &str) -> Result<Snapshot, String> {
    state.snapshot(id)
}

async fn fingerprint(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let project = state.project(&id).ok_or("Projet inconnu.")?;
        let (history, tree) = git::fingerprints(std::path::Path::new(&project.path))?;
        let events = state.store.lock().map(|s| s.events(&id).len()).unwrap_or(0);
        Ok(json!({ "value": crate::hash_text(&format!("{history}{tree}{events}")) }))
    })
    .await
}

fn commit_json(snap: &Snapshot, commit: &git::Commit) -> Value {
    json!({
        "hash": commit.hash,
        "parents": commit.parents,
        "author": commit.author,
        "email": commit.email,
        "date": commit.date,
        "subject": commit.subject,
        "refs": commit.refs,
        "additions": commit.additions(),
        "deletions": commit.deletions(),
        "files": commit.files.len(),
        "areas": areas_touched(&snap.project, commit),
        "references": analysis::references(&commit.subject),
    })
}

async fn overview(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        let tree = git::working_tree(&snap.repo)?;
        let branches = git::branches(&snap.repo).unwrap_or_default();
        let tags = git::tags(&snap.repo).unwrap_or_default();
        let code = state.code_stats(&snap)?;
        let activity = analysis::activity(&snap.project, &snap.commits);
        let contributors = analysis::contributors(&snap.project, &snap.commits);
        let (tasks, events) = {
            let store = state.store.lock().map_err(|_| "Magasin indisponible.")?;
            (store.checklist(&id), store.events(&id))
        };
        let progress = analysis::progress(&snap.project, &tasks);
        let today = chrono::Local::now().date_naive();
        let today_text = today.format("%Y-%m-%d").to_string();
        let week_start = (today - chrono::Duration::days(6)).format("%Y-%m-%d").to_string();
        let today_day = activity.days.iter().find(|d| d.date == today_text).cloned().unwrap_or_default();
        let week = activity.days.iter().filter(|d| d.date >= week_start).fold((0u32, 0u64, 0u64, 0i64), |acc, d| {
            (acc.0 + d.commits, acc.1 + d.additions, acc.2 + d.deletions, acc.3 + d.minutes)
        });
        let head = run_head(&snap);

        Ok(json!({
            "project": snap.project,
            "fingerprint": snap.fingerprint,
            "remote": git::remote_url(&snap.repo),
            "head": head,
            "workingTree": tree,
            "totals": {
                "commits": snap.commits.len(),
                "contributors": contributors.len(),
                "branches": branches.iter().filter(|b| !b.is_remote).count(),
                "remoteBranches": branches.iter().filter(|b| b.is_remote).count(),
                "tags": tags.len(),
                "files": code.files,
                "lines": code.lines,
                "additions": snap.commits.iter().map(|c| c.additions()).sum::<u64>(),
                "deletions": snap.commits.iter().map(|c| c.deletions()).sum::<u64>(),
            },
            "progress": progress,
            "today": today_day,
            "week": { "commits": week.0, "additions": week.1, "deletions": week.2, "minutes": week.3 },
            "streak": activity.streak,
            "longestStreak": activity.longest_streak,
            "activeDays": activity.active_days,
            "totalMinutes": activity.total_minutes,
            "firstCommit": snap.commits.last().map(|c| &c.date),
            "lastCommit": snap.commits.first().map(|c| &c.date),
            "recentCommits": snap.commits.iter().take(8).map(|c| commit_json(&snap, c)).collect::<Vec<_>>(),
            "recentEvents": events.iter().take(8).collect::<Vec<_>>(),
            "codeAreas": code.areas,
            "languages": code.languages.iter().take(8).collect::<Vec<_>>(),
            "days": activity.days.iter().rev().take(30).collect::<Vec<_>>(),
        }))
    })
    .await
}

fn run_head(snap: &Snapshot) -> Option<Value> {
    let hash = git::run(&snap.repo, &["rev-parse", "HEAD"]).ok()?;
    let hash = hash.trim();
    let commit = snap.commits.iter().find(|c| c.hash == hash)?;
    Some(commit_json(snap, commit))
}

#[derive(Deserialize)]
struct CommitQuery {
    limit: Option<usize>,
    offset: Option<usize>,
    q: Option<String>,
    author: Option<String>,
    area: Option<String>,
}

async fn commits(State(state): State<Shared>, Path(id): Path<String>, Query(query): Query<CommitQuery>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        let needle = query.q.unwrap_or_default().to_lowercase();
        let author = query.author.unwrap_or_default().to_lowercase();
        let area = query.area.unwrap_or_default();
        let matching: Vec<&git::Commit> = snap
            .commits
            .iter()
            .filter(|c| needle.is_empty() || c.subject.to_lowercase().contains(&needle) || c.hash.starts_with(&needle))
            .filter(|c| author.is_empty() || c.author.to_lowercase() == author)
            .filter(|c| area.is_empty() || areas_touched(&snap.project, c).contains(&area))
            .collect();
        let offset = query.offset.unwrap_or(0);
        let limit = query.limit.unwrap_or(50).min(500);
        Ok(json!({
            "total": matching.len(),
            "items": matching.iter().skip(offset).take(limit).map(|c| commit_json(&snap, c)).collect::<Vec<_>>(),
        }))
    })
    .await
}

async fn commit_detail(State(state): State<Shared>, Path((id, hash)): Path<(String, String)>) -> ApiResult {
    blocking(move || {
        let project = state.project(&id).ok_or("Projet inconnu.")?;
        let detail = git::commit_detail(std::path::Path::new(&project.path), &hash)?;
        let files: Vec<Value> = detail
            .files
            .iter()
            .map(|f| json!({ "path": f.path, "additions": f.additions, "deletions": f.deletions, "area": project.area_of(&f.path) }))
            .collect();
        let mut value = json!(detail);
        value["files"] = json!(files);
        Ok(value)
    })
    .await
}

#[derive(Deserialize)]
struct GraphQuery {
    limit: Option<usize>,
}

async fn graph_rows(State(state): State<Shared>, Path(id): Path<String>, Query(query): Query<GraphQuery>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        let limit = query.limit.unwrap_or(400).min(5000);
        let commits: Vec<git::Commit> = snap.commits.iter().take(limit).cloned().collect();
        Ok(json!(graph::layout(&commits)))
    })
    .await
}

async fn activity(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        Ok(json!(analysis::activity(&snap.project, &snap.commits)))
    })
    .await
}

async fn stats(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        let code = state.code_stats(&snap)?;
        Ok(json!(*code))
    })
    .await
}

async fn contributors(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        Ok(json!(analysis::contributors(&snap.project, &snap.commits)))
    })
    .await
}

async fn branches(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        Ok(json!({ "branches": git::branches(&snap.repo)?, "tags": git::tags(&snap.repo)? }))
    })
    .await
}

async fn logs(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let project = state.project(&id).ok_or("Projet inconnu.")?;
        let events = state.store.lock().map(|s| s.events(&id)).unwrap_or_default();
        let reflog = git::reflog(std::path::Path::new(&project.path), 300)?;
        Ok(json!({ "events": events, "reflog": reflog }))
    })
    .await
}

// ---------------------------------------------------------------- checklist

fn now() -> String {
    chrono::Local::now().to_rfc3339()
}

fn event(kind: &str, message: &str, detail: Vec<String>) -> Event {
    Event { at: now(), kind: kind.into(), message: message.into(), detail }
}

async fn checklist(State(state): State<Shared>, Path(id): Path<String>) -> ApiResult {
    blocking(move || {
        let snap = snapshot(&state, &id)?;
        let tasks = state.store.lock().map(|s| s.checklist(&id)).unwrap_or_default();
        let linked = analysis::linked_commits(&tasks, &snap.commits);
        let dates: HashMap<&str, &str> = snap.commits.iter().map(|c| (c.hash.as_str(), c.date.as_str())).collect();
        let items: Vec<Value> = tasks
            .iter()
            .map(|task| {
                let hashes = linked.get(&task.id).cloned().unwrap_or_default();
                let last = hashes.iter().filter_map(|h| dates.get(h.as_str())).max().copied();
                let mut value = json!(task);
                value["commits"] = json!(hashes.iter().take(20).collect::<Vec<_>>());
                value["commitCount"] = json!(hashes.len());
                value["lastCommit"] = json!(last);
                value
            })
            .collect();
        Ok(json!({ "items": items, "progress": analysis::progress(&snap.project, &tasks) }))
    })
    .await
}

#[derive(Deserialize)]
struct NewTask {
    title: String,
    #[serde(default)]
    group: String,
    area: Option<String>,
    #[serde(default)]
    refs: Vec<String>,
}

async fn add_task(State(state): State<Shared>, Path(id): Path<String>, Json(input): Json<NewTask>) -> ApiResult {
    if input.title.trim().is_empty() {
        return Err(bad("Le titre est obligatoire."));
    }
    let store = state.store.lock().map_err(|_| bad("Magasin indisponible."))?;
    let project = store.project(&id).ok_or_else(not_found)?;
    let mut tasks = store.checklist(&id);
    let mut refs = input.refs;
    refs.extend(analysis::references(&input.title));
    let mut n = tasks.len() + 1;
    while tasks.iter().any(|t| t.id == format!("task-{n}")) {
        n += 1;
    }
    let task = Task {
        id: format!("task-{n}"),
        area: input.area.unwrap_or_else(|| projects::guess_area(&project, &input.title)),
        title: input.title.trim().into(),
        group: input.group,
        refs,
        status: TaskStatus::Todo,
        note: String::new(),
        updated_at: now(),
    };
    tasks.push(task.clone());
    store.save_checklist(&id, &tasks).map_err(bad)?;
    store.append_event(&id, &event("task", &format!("Tâche ajoutée : {}", task.title), vec![]));
    Ok(Json(json!(task)))
}

#[derive(Deserialize)]
struct TaskUpdate {
    status: Option<TaskStatus>,
    area: Option<String>,
    note: Option<String>,
    title: Option<String>,
    group: Option<String>,
}

async fn update_task(State(state): State<Shared>, Path((id, task_id)): Path<(String, String)>, Json(input): Json<TaskUpdate>) -> ApiResult {
    let store = state.store.lock().map_err(|_| bad("Magasin indisponible."))?;
    let mut tasks = store.checklist(&id);
    let task = tasks.iter_mut().find(|t| t.id == task_id).ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Tâche inconnue.".into()))?;
    let previous = task.status;
    if let Some(status) = input.status {
        task.status = status;
    }
    if let Some(area) = input.area {
        task.area = area;
    }
    if let Some(note) = input.note {
        task.note = note;
    }
    if let Some(title) = input.title.filter(|t| !t.trim().is_empty()) {
        task.title = title.trim().into();
    }
    if let Some(group) = input.group {
        task.group = group;
    }
    task.updated_at = now();
    let updated = task.clone();
    store.save_checklist(&id, &tasks).map_err(bad)?;
    if previous != updated.status {
        let label = match updated.status {
            TaskStatus::Done => "terminée",
            TaskStatus::Doing => "en cours",
            TaskStatus::Todo => "à faire",
        };
        store.append_event(&id, &event("task", &format!("{} {} : {}", updated.id, label, updated.title), vec![]));
    }
    Ok(Json(json!(updated)))
}

async fn remove_task(State(state): State<Shared>, Path((id, task_id)): Path<(String, String)>) -> ApiResult {
    let store = state.store.lock().map_err(|_| bad("Magasin indisponible."))?;
    let mut tasks = store.checklist(&id);
    tasks.retain(|t| t.id != task_id);
    store.save_checklist(&id, &tasks).map_err(bad)?;
    Ok(Json(json!({ "removed": task_id })))
}

#[derive(Deserialize)]
struct ImportRequest {
    /// `json` (liste de tâches) ou `markdown` (cases à cocher).
    format: String,
    content: String,
    #[serde(default)]
    replace: bool,
}

async fn import_checklist(State(state): State<Shared>, Path(id): Path<String>, Json(input): Json<ImportRequest>) -> ApiResult {
    let store = state.store.lock().map_err(|_| bad("Magasin indisponible."))?;
    let project = store.project(&id).ok_or_else(not_found)?;
    let items = match input.format.as_str() {
        "json" => serde_json::from_str::<Vec<projects::ImportedTask>>(&input.content)
            .map_err(|e| bad(format!("JSON invalide : {e}")))?,
        "markdown" => projects::parse_markdown(&input.content),
        _ => return Err(bad("Format inconnu : json ou markdown.")),
    };
    let incoming = projects::from_imported(&project, items, &now());
    let count = incoming.len();
    let tasks = projects::merge(store.checklist(&id), incoming, input.replace);
    store.save_checklist(&id, &tasks).map_err(bad)?;
    store.append_event(&id, &event("task", &format!("{count} tâche(s) importée(s)"), vec![]));
    Ok(Json(json!({ "imported": count, "total": tasks.len() })))
}
