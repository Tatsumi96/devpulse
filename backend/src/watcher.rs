//! Surveille les dépôts suivis et inscrit au journal ce qui change : commits, branches, fichiers.

use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use crate::git;
use crate::state::AppState;
use crate::store::{Event, Project};

const INTERVAL: Duration = Duration::from_secs(3);
const MAX_LISTED: usize = 10;

#[derive(Clone, PartialEq)]
struct RepoState {
    head_ref: String,
    refs: BTreeMap<String, String>,
    dirty: Vec<String>,
}

fn read_state(repo: &Path) -> Option<RepoState> {
    let head_ref = git::run(repo, &["rev-parse", "--abbrev-ref", "HEAD"]).ok()?.trim().to_owned();
    let refs = git::run(repo, &["for-each-ref", "--format=%(refname)\u{1f}%(objectname)", "refs/heads", "refs/remotes", "refs/tags"])
        .ok()?
        .lines()
        .filter_map(|l| l.split_once('\u{1f}').map(|(a, b)| (a.to_owned(), b.to_owned())))
        .collect();
    let mut dirty: Vec<String> = git::working_tree(repo).ok()?.files.into_iter().map(|f| format!("{} {}", f.code.trim(), f.path)).collect();
    dirty.sort();
    Some(RepoState { head_ref, refs, dirty })
}

fn event(kind: &str, message: String, detail: Vec<String>) -> Event {
    Event { at: chrono::Local::now().to_rfc3339(), kind: kind.into(), message, detail }
}

fn short_ref(name: &str) -> &str {
    name.trim_start_matches("refs/heads/").trim_start_matches("refs/remotes/").trim_start_matches("refs/tags/")
}

/// Compare deux états et décrit les changements.
fn diff(repo: &Path, before: &RepoState, after: &RepoState) -> Vec<Event> {
    let mut events = Vec::new();
    if before.head_ref != after.head_ref {
        events.push(event("checkout", format!("Passage sur {}", after.head_ref), vec![format!("depuis {}", before.head_ref)]));
    }
    for (name, hash) in &after.refs {
        let is_local = name.starts_with("refs/heads/");
        let is_tag = name.starts_with("refs/tags/");
        match before.refs.get(name) {
            None if is_tag => events.push(event("ref", format!("Tag créé : {}", short_ref(name)), vec![])),
            None if is_local => events.push(event("ref", format!("Branche créée : {}", short_ref(name)), vec![])),
            None => events.push(event("sync", format!("Branche distante : {}", short_ref(name)), vec![])),
            Some(old) if old != hash => {
                let range = format!("{old}..{hash}");
                let log = git::run(repo, &["log", "--format=%h %s", &range]).unwrap_or_default();
                let lines: Vec<String> = log.lines().map(str::to_owned).collect();
                let count = lines.len();
                let detail = lines.into_iter().take(MAX_LISTED).collect();
                if is_local {
                    let message = match count {
                        0 => format!("{} réécrite (reset ou rebase)", short_ref(name)),
                        1 => format!("Nouveau commit sur {}", short_ref(name)),
                        n => format!("{n} nouveaux commits sur {}", short_ref(name)),
                    };
                    events.push(event(if count == 0 { "rewrite" } else { "commit" }, message, detail));
                } else if !is_tag {
                    events.push(event("sync", format!("{} mise à jour ({count} commit(s))", short_ref(name)), detail));
                }
            }
            Some(_) => {}
        }
    }
    for name in before.refs.keys().filter(|n| !after.refs.contains_key(*n)) {
        events.push(event("ref", format!("Supprimée : {}", short_ref(name)), vec![]));
    }
    if before.dirty != after.dirty {
        let message = match after.dirty.len() {
            0 => "Arbre de travail propre".to_owned(),
            1 => "1 fichier modifié non commité".to_owned(),
            n => format!("{n} fichiers modifiés non commités"),
        };
        let changed: Vec<String> = after.dirty.iter().filter(|f| !before.dirty.contains(f)).take(MAX_LISTED).cloned().collect();
        events.push(event("worktree", message, changed));
    }
    events
}

pub async fn run(state: Arc<AppState>) {
    let mut known: HashMap<String, RepoState> = HashMap::new();
    let mut ticker = tokio::time::interval(INTERVAL);
    loop {
        ticker.tick().await;
        let projects: Vec<Project> = state.store.lock().map(|s| s.projects()).unwrap_or_default();
        let previous = known.clone();
        let result = tokio::task::spawn_blocking(move || {
            projects
                .into_iter()
                .filter_map(|p| read_state(Path::new(&p.path)).map(|s| (p, s)))
                .map(|(project, current)| {
                    let events = match previous.get(&project.id) {
                        Some(before) if before != &current => diff(Path::new(&project.path), before, &current),
                        Some(_) => Vec::new(),
                        None => vec![event("watch", format!("Surveillance active sur {}", current.head_ref), vec![])],
                    };
                    (project.id, current, events)
                })
                .collect::<Vec<_>>()
        })
        .await;
        let Ok(updates) = result else { continue };
        let mut seen = Vec::new();
        for (id, current, events) in updates {
            if let Ok(store) = state.store.lock() {
                for e in &events {
                    store.append_event(&id, e);
                }
            }
            seen.push(id.clone());
            known.insert(id, current);
        }
        known.retain(|id, _| seen.contains(id));
    }
}
