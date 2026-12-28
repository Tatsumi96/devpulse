//! Ajout d'un projet, détection de ses parties, découverte de dépôts et import de checklist.

use std::path::{Path, PathBuf};

use serde::Deserialize;

use crate::analysis::references;
use crate::git;
use crate::store::{Area, Project, Task, TaskStatus};

/// Noms de dossiers reconnus pour chaque partie, dans l'ordre d'affichage.
const AREA_HINTS: &[(&str, &str, &[&str])] = &[
    ("frontend", "Frontend", &["frontend", "front", "web", "client", "ui", "app", "apps/web", "packages/web"]),
    ("backend", "Backend", &["backend", "back", "server", "api", "src-tauri", "services", "apps/api", "packages/api"]),
    ("docs", "Docs", &["docs", "doc", "documentation"]),
];
const MAX_DISCOVERY_DEPTH: usize = 4;
const SKIPPED_DIRECTORIES: &[&str] = &["node_modules", "target", ".cache", ".local", ".cargo", ".rustup", "go", ".npm", ".pnpm-store", "dist", "build", ".git"];

pub fn detect_areas(repo: &Path) -> Vec<Area> {
    let mut areas = Vec::new();
    for (id, label, names) in AREA_HINTS {
        let prefixes: Vec<String> = names
            .iter()
            .filter(|name| repo.join(name).is_dir())
            .map(|name| format!("{name}/"))
            .collect();
        if !prefixes.is_empty() {
            areas.push(Area { id: (*id).into(), label: (*label).into(), prefixes });
        }
    }
    if areas.is_empty() && repo.join("src").is_dir() {
        areas.push(Area { id: "code".into(), label: "Code".into(), prefixes: vec!["src/".into()] });
    }
    areas
}

pub fn new_project(path: &str, name: Option<String>, existing: &[Project]) -> Result<Project, String> {
    let expanded = expand_home(path.trim());
    if !expanded.is_dir() {
        return Err(format!("Dossier introuvable : {}", expanded.display()));
    }
    if !git::is_repository(&expanded) {
        return Err("Ce dossier n'est pas un dépôt git.".into());
    }
    let root = PathBuf::from(git::toplevel(&expanded)?);
    let root_text = root.display().to_string();
    if existing.iter().any(|p| p.path == root_text) {
        return Err("Ce dépôt est déjà suivi.".into());
    }
    let name = name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| root.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "projet".into()));
    let base = slug(&name);
    let mut id = base.clone();
    let mut n = 2;
    while existing.iter().any(|p| p.id == id) {
        id = format!("{base}-{n}");
        n += 1;
    }
    Ok(Project {
        id,
        name: name.trim().to_owned(),
        areas: detect_areas(&root),
        path: root_text,
        added_at: chrono::Local::now().to_rfc3339(),
    })
}

fn slug(text: &str) -> String {
    let mut slug = String::new();
    for c in text.to_lowercase().chars() {
        let c = match c {
            'à' | 'â' | 'ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'î' | 'ï' => 'i',
            'ô' | 'ö' => 'o',
            'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            c => c,
        };
        if c.is_ascii_alphanumeric() {
            slug.push(c);
        } else if !slug.ends_with('-') && !slug.is_empty() {
            slug.push('-');
        }
    }
    let slug = slug.trim_end_matches('-').to_owned();
    if slug.is_empty() { "projet".into() } else { slug }
}

pub fn expand_home(path: &str) -> PathBuf {
    match path.strip_prefix("~") {
        Some(rest) => PathBuf::from(std::env::var("HOME").unwrap_or_default()).join(rest.trim_start_matches('/')),
        None => PathBuf::from(path),
    }
}

/// Dépôts git sous un dossier, sans descendre dans les dépendances ni les dossiers cachés.
pub fn discover(root: &Path) -> Vec<String> {
    let mut found = Vec::new();
    walk(root, 0, &mut found);
    found.sort();
    found
}

fn walk(dir: &Path, depth: usize, found: &mut Vec<String>) {
    if dir.join(".git").exists() {
        found.push(dir.display().to_string());
        return;
    }
    if depth >= MAX_DISCOVERY_DEPTH {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let is_dir = entry.file_type().is_ok_and(|t| t.is_dir());
        if !is_dir || name.starts_with('.') || SKIPPED_DIRECTORIES.contains(&name.as_str()) {
            continue;
        }
        walk(&entry.path(), depth + 1, found);
    }
}

// ---------------------------------------------------------------- checklist

pub fn parse_status(text: &str) -> TaskStatus {
    let t = text.trim().to_lowercase();
    match t.as_str() {
        "done" | "fait" | "terminé" | "termine" | "x" | "ok" | "closed" | "complete" | "completed" => TaskStatus::Done,
        "doing" | "en cours" | "in progress" | "in_progress" | "wip" | "~" | "-" => TaskStatus::Doing,
        _ => TaskStatus::Todo,
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedTask {
    pub id: Option<String>,
    pub title: String,
    #[serde(default)]
    pub group: String,
    #[serde(default)]
    pub refs: Vec<String>,
    pub area: Option<String>,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub note: String,
}

/// Partie déduite des mots d'une tâche : vocabulaire d'écran ou de serveur.
pub fn guess_area(project: &Project, text: &str) -> String {
    let t = text.to_lowercase();
    let has = |id: &str| project.areas.iter().any(|a| a.id == id);
    if t.contains("#front") || t.contains("[front]") {
        return "frontend".into();
    }
    if t.contains("#back") || t.contains("[back]") {
        return "backend".into();
    }
    const FRONT: &[&str] = &["écran", "ecran", "formulaire", "bouton", "afficher", "interface", "menu", "mise en page", "rediriger", "champ", "filtre", "recherche", "composant", "page", "affichage", "intégrer", "liste", "imprimer", "design"];
    const BACK: &[&str] = &["table", "base de données", "migration", "enregistrer", "calculer", "hacher", "côté serveur", "vérifier", "notifier", "interdire", "refuser", "conserver", "appliquer", "automatiquement", "journal", "api", "commande", "sauvegard", "synchronis", "bloquer", "transaction", "désactiver", "chiffr", "rust", "sql"];
    let score = |words: &[&str]| words.iter().filter(|w| t.contains(*w)).count();
    let (front, back) = (score(FRONT), score(BACK));
    let area = if front == 0 && back == 0 {
        "other"
    } else if front >= back {
        "frontend"
    } else {
        "backend"
    };
    if area != "other" && !has(area) { "other".into() } else { area.into() }
}

pub fn from_imported(project: &Project, items: Vec<ImportedTask>, now: &str) -> Vec<Task> {
    items
        .into_iter()
        .enumerate()
        .filter(|(_, item)| !item.title.trim().is_empty())
        .map(|(index, item)| {
            let mut refs = item.refs;
            for r in references(&item.title) {
                if !refs.contains(&r) {
                    refs.push(r);
                }
            }
            let id = item.id.filter(|i| !i.trim().is_empty()).unwrap_or_else(|| format!("task-{}", index + 1));
            Task {
                // Le titre décide ; l'étape ne sert que si le titre ne dit rien.
                area: item.area.unwrap_or_else(|| match guess_area(project, &item.title).as_str() {
                    "other" => guess_area(project, &item.group),
                    area => area.to_owned(),
                }),
                status: parse_status(&item.status),
                id,
                title: item.title.trim().to_owned(),
                group: item.group,
                refs,
                note: item.note,
                updated_at: now.to_owned(),
            }
        })
        .collect()
}

/// `- [ ] titre` / `- [x] titre` ; les titres `#` donnent l'étape.
pub fn parse_markdown(text: &str) -> Vec<ImportedTask> {
    let mut group = String::new();
    let mut tasks = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim_start();
        if let Some(heading) = trimmed.strip_prefix('#') {
            group = heading.trim_start_matches('#').trim().to_owned();
            continue;
        }
        let Some(rest) = trimmed.strip_prefix("- [").or_else(|| trimmed.strip_prefix("* [")) else { continue };
        let Some((mark, title)) = rest.split_once(']') else { continue };
        let status = match mark.trim() {
            "x" | "X" => "done",
            "~" | "-" | "/" => "doing",
            _ => "todo",
        };
        tasks.push(ImportedTask {
            id: references(title).into_iter().next(),
            title: title.trim().to_owned(),
            group: group.clone(),
            refs: Vec::new(),
            area: None,
            status: status.into(),
            note: String::new(),
        });
    }
    // Deux tâches avec la même référence : l'identifiant devient unique.
    let mut seen: Vec<String> = Vec::new();
    for (i, task) in tasks.iter_mut().enumerate() {
        if let Some(id) = &task.id {
            if seen.contains(id) {
                task.id = Some(format!("{id}-{}", i + 1));
            } else {
                seen.push(id.clone());
            }
        }
    }
    tasks
}

/// Fusionne : une tâche de même identifiant est remplacée, les autres sont ajoutées.
pub fn merge(existing: Vec<Task>, incoming: Vec<Task>, replace_all: bool) -> Vec<Task> {
    if replace_all {
        return incoming;
    }
    let mut tasks = existing;
    for task in incoming {
        match tasks.iter_mut().find(|t| t.id == task.id) {
            Some(slot) => *slot = task,
            None => tasks.push(task),
        }
    }
    tasks
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn markdown_reads_groups_and_states() {
        let tasks = parse_markdown("# Étape 1\n- [x] US-01 Créer la table\n- [ ] Écran de connexion\n## Étape 2\n* [~] T-003 Menu");
        assert_eq!(tasks.len(), 3);
        assert_eq!(tasks[0].status, "done");
        assert_eq!(tasks[0].id.as_deref(), Some("US-01"));
        assert_eq!(tasks[2].group, "Étape 2");
        assert_eq!(tasks[2].status, "doing");
    }

    #[test]
    fn title_decides_the_area_before_the_group() {
        let project = Project {
            id: "p".into(),
            name: "p".into(),
            path: "/".into(),
            areas: vec![
                Area { id: "frontend".into(), label: "Frontend".into(), prefixes: vec![] },
                Area { id: "backend".into(), label: "Backend".into(), prefixes: vec![] },
            ],
            added_at: String::new(),
        };
        let tasks = from_imported(&project, vec![ImportedTask {
            id: None,
            title: "Enregistrer le compte et son rôle en une seule opération".into(),
            group: "2. Comptes et interfaces des employés".into(),
            refs: vec![],
            area: None,
            status: String::new(),
            note: String::new(),
        }], "");
        assert_eq!(tasks[0].area, "backend");
        assert_eq!(guess_area(&project, "Afficher le journal"), "frontend");
        assert_eq!(guess_area(&project, "Un suivi puis aujourd'hui"), "other");
    }

    #[test]
    fn slug_is_ascii() {
        assert_eq!(slug("Mon super projet"), "mon-super-projet");
        assert_eq!(slug("Été 2026!"), "ete-2026");
    }
}
