//! Données propres à l'outil (projets suivis, checklists, journal), hors des dépôts suivis.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

/// Partie d'un projet, reconnue par le début des chemins de fichiers.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Area {
    pub id: String,
    pub label: String,
    pub prefixes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub path: String,
    pub areas: Vec<Area>,
    pub added_at: String,
}

impl Project {
    /// Partie à laquelle appartient un fichier ; `other` si aucune ne correspond.
    pub fn area_of(&self, path: &str) -> &str {
        self.areas
            .iter()
            .find(|area| area.prefixes.iter().any(|prefix| path.starts_with(prefix.as_str())))
            .map_or("other", |area| area.id.as_str())
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TaskStatus {
    Todo,
    Doing,
    Done,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub group: String,
    /// Références cherchées dans les messages de commit (ex. `US-04`, `T-019`).
    #[serde(default)]
    pub refs: Vec<String>,
    /// Identifiant d'une partie du projet, ou `other`.
    #[serde(default = "other")]
    pub area: String,
    pub status: TaskStatus,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub updated_at: String,
}

fn other() -> String {
    "other".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub at: String,
    pub kind: String,
    pub message: String,
    #[serde(default)]
    pub detail: Vec<String>,
}

const MAX_EVENTS_READ: usize = 1000;

pub struct Store {
    root: PathBuf,
}

impl Store {
    pub fn open(root: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&root).map_err(|e| format!("Dossier de données inaccessible : {e}"))?;
        Ok(Self { root })
    }

    fn projects_file(&self) -> PathBuf {
        self.root.join("projects.json")
    }

    fn project_dir(&self, id: &str) -> PathBuf {
        self.root.join("projects").join(id)
    }

    pub fn projects(&self) -> Vec<Project> {
        read_json(&self.projects_file()).unwrap_or_default()
    }

    pub fn project(&self, id: &str) -> Option<Project> {
        self.projects().into_iter().find(|p| p.id == id)
    }

    pub fn save_projects(&self, projects: &[Project]) -> Result<(), String> {
        write_json(&self.projects_file(), &projects)
    }

    pub fn checklist(&self, id: &str) -> Vec<Task> {
        read_json(&self.project_dir(id).join("checklist.json")).unwrap_or_default()
    }

    pub fn save_checklist(&self, id: &str, tasks: &[Task]) -> Result<(), String> {
        write_json(&self.project_dir(id).join("checklist.json"), &tasks)
    }

    pub fn append_event(&self, id: &str, event: &Event) {
        let dir = self.project_dir(id);
        let _ = fs::create_dir_all(&dir);
        let line = serde_json::to_string(event).unwrap_or_default();
        if let Ok(mut file) =
            fs::OpenOptions::new().create(true).append(true).open(dir.join("events.jsonl"))
        {
            let _ = writeln!(file, "{line}");
        }
    }

    /// Événements du plus récent au plus ancien.
    pub fn events(&self, id: &str) -> Vec<Event> {
        let text = fs::read_to_string(self.project_dir(id).join("events.jsonl")).unwrap_or_default();
        let mut events: Vec<Event> =
            text.lines().rev().take(MAX_EVENTS_READ).filter_map(|l| serde_json::from_str(l).ok()).collect();
        events.truncate(MAX_EVENTS_READ);
        events
    }

    pub fn remove_project_data(&self, id: &str) {
        let _ = fs::remove_dir_all(self.project_dir(id));
    }
}

fn read_json<T: for<'de> Deserialize<'de>>(path: &Path) -> Option<T> {
    serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
}

/// Écrit dans un fichier temporaire puis le renomme : un arrêt brutal ne laisse pas de JSON tronqué.
fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    let temporary = path.with_extension("tmp");
    fs::write(&temporary, text).map_err(|e| e.to_string())?;
    fs::rename(&temporary, path).map_err(|e| e.to_string())
}
