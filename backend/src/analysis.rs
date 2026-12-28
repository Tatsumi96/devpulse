//! Calculs à partir de l'historique et des fichiers : activité, contributeurs, code, progression.

use std::collections::{BTreeMap, HashMap};
use std::path::Path;

use chrono::{DateTime, Datelike, FixedOffset, Local, NaiveDate, Timelike};
use serde::Serialize;

use crate::git::Commit;
use crate::store::{Project, Task, TaskStatus};

/// Au-delà de cet écart, deux commits n'appartiennent pas à la même séance de travail.
const SESSION_GAP_MINUTES: i64 = 120;
/// Temps compté pour le premier commit d'une séance (le travail qui l'a précédé).
const SESSION_START_MINUTES: i64 = 30;
/// Fichiers ignorés dans le décompte des lignes : générés, pas écrits.
const GENERATED_FILES: &[&str] =
    &["pnpm-lock.yaml", "package-lock.json", "yarn.lock", "Cargo.lock", "bun.lockb", "go.sum", "poetry.lock"];
const MAX_FILE_BYTES: u64 = 1_000_000;

pub fn parse_date(iso: &str) -> Option<DateTime<FixedOffset>> {
    DateTime::parse_from_rfc3339(iso).ok()
}

/// Jour calendaire du commit, à l'heure locale de son auteur.
pub fn day_of(iso: &str) -> String {
    iso.get(..10).unwrap_or_default().to_owned()
}

pub fn areas_touched(project: &Project, commit: &Commit) -> Vec<String> {
    let mut areas: Vec<String> = Vec::new();
    for file in &commit.files {
        let area = project.area_of(&file.path).to_owned();
        if !areas.contains(&area) {
            areas.push(area);
        }
    }
    areas
}

// ---------------------------------------------------------------- activité

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Day {
    pub date: String,
    pub commits: u32,
    pub additions: u64,
    pub deletions: u64,
    /// Temps de développement estimé, en minutes.
    pub minutes: i64,
    /// Lignes changées par partie du projet.
    pub areas: BTreeMap<String, u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    pub days: Vec<Day>,
    /// `punchcard[jour][heure]`, lundi = 0.
    pub punchcard: Vec<Vec<u32>>,
    pub streak: u32,
    pub longest_streak: u32,
    pub active_days: u32,
    pub total_minutes: i64,
}

/// Minutes estimées par commit : écart avec le commit précédent du même auteur s'il est proche.
fn estimated_minutes(commits: &[Commit]) -> HashMap<String, i64> {
    let mut by_author: HashMap<String, Vec<(DateTime<FixedOffset>, &str)>> = HashMap::new();
    for commit in commits {
        if let Some(date) = parse_date(&commit.date) {
            by_author.entry(commit.email.to_lowercase()).or_default().push((date, &commit.hash));
        }
    }
    let mut minutes = HashMap::new();
    for list in by_author.values_mut() {
        list.sort_by_key(|(date, _)| *date);
        let mut previous: Option<DateTime<FixedOffset>> = None;
        for (date, hash) in list.iter() {
            let gap = previous.map(|p| (*date - p).num_minutes());
            let spent = match gap {
                Some(gap) if gap <= SESSION_GAP_MINUTES => gap.max(1),
                _ => SESSION_START_MINUTES,
            };
            minutes.insert((*hash).to_owned(), spent);
            previous = Some(*date);
        }
    }
    minutes
}

pub fn activity(project: &Project, commits: &[Commit]) -> Activity {
    let minutes = estimated_minutes(commits);
    let mut days: BTreeMap<String, Day> = BTreeMap::new();
    let mut punchcard = vec![vec![0u32; 24]; 7];

    for commit in commits {
        let date = day_of(&commit.date);
        let day = days.entry(date.clone()).or_insert_with(|| Day { date, ..Day::default() });
        day.commits += 1;
        day.additions += commit.additions();
        day.deletions += commit.deletions();
        day.minutes += minutes.get(&commit.hash).copied().unwrap_or(0);
        for file in &commit.files {
            *day.areas.entry(project.area_of(&file.path).to_owned()).or_default() +=
                file.additions + file.deletions;
        }
        if let Some(at) = parse_date(&commit.date) {
            punchcard[at.weekday().num_days_from_monday() as usize][at.hour() as usize] += 1;
        }
    }

    let active: Vec<NaiveDate> =
        days.keys().filter_map(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok()).collect();
    let (streak, longest_streak) = streaks(&active, Local::now().date_naive());
    let total_minutes = days.values().map(|d| d.minutes).sum();

    Activity {
        active_days: days.len() as u32,
        days: days.into_values().collect(),
        punchcard,
        streak,
        longest_streak,
        total_minutes,
    }
}

/// Série en cours (jusqu'à aujourd'hui ou hier) et plus longue série de jours actifs.
fn streaks(sorted_days: &[NaiveDate], today: NaiveDate) -> (u32, u32) {
    let mut longest = 0;
    let mut run = 0;
    let mut previous: Option<NaiveDate> = None;
    for day in sorted_days {
        run = match previous {
            Some(p) if (*day - p).num_days() == 1 => run + 1,
            _ => 1,
        };
        longest = longest.max(run);
        previous = Some(*day);
    }
    let current = match previous {
        Some(last) if (today - last).num_days() <= 1 => run,
        _ => 0,
    };
    (current, longest)
}

// ---------------------------------------------------------------- contributeurs

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Contributor {
    pub name: String,
    pub emails: Vec<String>,
    pub commits: u32,
    pub additions: u64,
    pub deletions: u64,
    pub first: String,
    pub last: String,
    pub active_days: u32,
    pub minutes: i64,
    pub areas: BTreeMap<String, u64>,
    /// Commits par jour, pour la mini-courbe.
    pub days: BTreeMap<String, u32>,
}

pub fn contributors(project: &Project, commits: &[Commit]) -> Vec<Contributor> {
    let minutes = estimated_minutes(commits);
    let mut by_email: HashMap<String, Contributor> = HashMap::new();
    // Du plus ancien au plus récent : `first` puis `last` se remplissent naturellement.
    for commit in commits.iter().rev() {
        let email = commit.email.to_lowercase();
        let person = by_email.entry(email.clone()).or_insert_with(|| Contributor {
            name: commit.author.clone(),
            emails: vec![email],
            first: commit.date.clone(),
            ..Contributor::default()
        });
        person.name = commit.author.clone();
        person.commits += 1;
        person.additions += commit.additions();
        person.deletions += commit.deletions();
        person.last = commit.date.clone();
        person.minutes += minutes.get(&commit.hash).copied().unwrap_or(0);
        *person.days.entry(day_of(&commit.date)).or_default() += 1;
        for file in &commit.files {
            *person.areas.entry(project.area_of(&file.path).to_owned()).or_default() +=
                file.additions + file.deletions;
        }
    }
    // Une même personne peut avoir plusieurs adresses : on regroupe par nom.
    let mut by_name: HashMap<String, Contributor> = HashMap::new();
    for person in by_email.into_values() {
        let key = person.name.to_lowercase();
        match by_name.get_mut(&key) {
            None => {
                by_name.insert(key, person);
            }
            Some(existing) => merge(existing, person),
        }
    }
    let mut list: Vec<Contributor> = by_name
        .into_values()
        .map(|mut p| {
            p.active_days = p.days.len() as u32;
            p
        })
        .collect();
    list.sort_by(|a, b| b.commits.cmp(&a.commits).then(a.name.cmp(&b.name)));
    list
}

fn merge(into: &mut Contributor, other: Contributor) {
    into.emails.extend(other.emails);
    into.commits += other.commits;
    into.additions += other.additions;
    into.deletions += other.deletions;
    into.minutes += other.minutes;
    if other.first < into.first {
        into.first = other.first;
    }
    if other.last > into.last {
        into.last = other.last;
    }
    for (area, n) in other.areas {
        *into.areas.entry(area).or_default() += n;
    }
    for (day, n) in other.days {
        *into.days.entry(day).or_default() += n;
    }
}

// ---------------------------------------------------------------- code

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LanguageStat {
    pub name: String,
    pub files: u32,
    pub lines: u64,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AreaStat {
    pub area: String,
    pub files: u32,
    pub lines: u64,
    pub languages: Vec<LanguageStat>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStat {
    pub path: String,
    pub lines: u64,
    pub area: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Churn {
    pub path: String,
    pub commits: u32,
    pub additions: u64,
    pub deletions: u64,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CodeStats {
    pub files: u32,
    pub lines: u64,
    pub skipped_files: u32,
    pub languages: Vec<LanguageStat>,
    pub areas: Vec<AreaStat>,
    pub largest_files: Vec<FileStat>,
    pub churn: Vec<Churn>,
    pub months: Vec<Month>,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Month {
    pub month: String,
    pub commits: u32,
    pub additions: u64,
    pub deletions: u64,
}

pub fn language_of(path: &str) -> &'static str {
    let name = path.rsplit('/').next().unwrap_or(path);
    let extension = name.rsplit_once('.').map(|(_, e)| e.to_lowercase()).unwrap_or_default();
    match (name, extension.as_str()) {
        ("Dockerfile", _) => "Docker",
        ("Makefile", _) => "Makefile",
        (_, "ts" | "mts" | "cts") => "TypeScript",
        (_, "tsx") => "TSX",
        (_, "js" | "mjs" | "cjs") => "JavaScript",
        (_, "jsx") => "JSX",
        (_, "rs") => "Rust",
        (_, "py") => "Python",
        (_, "go") => "Go",
        (_, "java") => "Java",
        (_, "kt" | "kts") => "Kotlin",
        (_, "swift") => "Swift",
        (_, "c" | "h") => "C",
        (_, "cpp" | "cc" | "hpp") => "C++",
        (_, "cs") => "C#",
        (_, "php") => "PHP",
        (_, "rb") => "Ruby",
        (_, "dart") => "Dart",
        (_, "vue") => "Vue",
        (_, "svelte") => "Svelte",
        (_, "sql") => "SQL",
        (_, "css" | "scss" | "sass" | "less") => "CSS",
        (_, "html" | "htm") => "HTML",
        (_, "md" | "mdx") => "Markdown",
        (_, "json" | "jsonc") => "JSON",
        (_, "yml" | "yaml") => "YAML",
        (_, "toml") => "TOML",
        (_, "sh" | "bash" | "zsh") => "Shell",
        (_, "png" | "jpg" | "jpeg" | "gif" | "svg" | "ico" | "webp" | "icns") => "Image",
        _ => "Autre",
    }
}

pub fn code_stats(project: &Project, repo: &Path, tracked: &[String], commits: &[Commit]) -> CodeStats {
    let mut stats = CodeStats::default();
    let mut languages: HashMap<&str, LanguageStat> = HashMap::new();
    let mut areas: HashMap<String, (AreaStat, HashMap<&str, LanguageStat>)> = HashMap::new();
    let mut files = Vec::new();

    for path in tracked {
        let name = path.rsplit('/').next().unwrap_or(path);
        let full = repo.join(path);
        let size = std::fs::metadata(&full).map(|m| m.len()).unwrap_or(0);
        if GENERATED_FILES.contains(&name) || size > MAX_FILE_BYTES {
            stats.skipped_files += 1;
            continue;
        }
        let Ok(bytes) = std::fs::read(&full) else { continue };
        let language = language_of(path);
        let is_binary = bytes.iter().take(8000).any(|b| *b == 0);
        let lines = if is_binary { 0 } else { count_lines(&bytes) };
        let area = project.area_of(path).to_owned();

        stats.files += 1;
        stats.lines += lines;
        let entry = languages.entry(language).or_insert_with(|| LanguageStat { name: language.into(), ..Default::default() });
        entry.files += 1;
        entry.lines += lines;
        let (area_stat, area_languages) = areas
            .entry(area.clone())
            .or_insert_with(|| (AreaStat { area: area.clone(), ..Default::default() }, HashMap::new()));
        area_stat.files += 1;
        area_stat.lines += lines;
        let al = area_languages.entry(language).or_insert_with(|| LanguageStat { name: language.into(), ..Default::default() });
        al.files += 1;
        al.lines += lines;
        files.push(FileStat { path: path.clone(), lines, area });
    }

    stats.languages = sorted_languages(languages.into_values().collect());
    stats.areas = areas
        .into_values()
        .map(|(mut area, langs)| {
            area.languages = sorted_languages(langs.into_values().collect());
            area
        })
        .collect();
    stats.areas.sort_by(|a, b| b.lines.cmp(&a.lines));
    files.sort_by(|a, b| b.lines.cmp(&a.lines));
    files.truncate(15);
    stats.largest_files = files;
    stats.churn = churn(commits, tracked);
    stats.months = months(commits);
    stats
}

fn count_lines(bytes: &[u8]) -> u64 {
    if bytes.is_empty() {
        return 0;
    }
    let newlines = bytes.iter().filter(|b| **b == b'\n').count() as u64;
    if bytes.last() == Some(&b'\n') { newlines } else { newlines + 1 }
}

fn sorted_languages(mut list: Vec<LanguageStat>) -> Vec<LanguageStat> {
    list.sort_by(|a, b| b.lines.cmp(&a.lines).then(b.files.cmp(&a.files)));
    list
}

/// Fichiers encore suivis les plus souvent modifiés.
fn churn(commits: &[Commit], tracked: &[String]) -> Vec<Churn> {
    let tracked: std::collections::HashSet<&str> = tracked.iter().map(String::as_str).collect();
    let mut map: HashMap<&str, Churn> = HashMap::new();
    for commit in commits {
        for file in &commit.files {
            if !tracked.contains(file.path.as_str()) {
                continue;
            }
            let entry = map.entry(&file.path).or_insert_with(|| Churn {
                path: file.path.clone(),
                commits: 0,
                additions: 0,
                deletions: 0,
            });
            entry.commits += 1;
            entry.additions += file.additions;
            entry.deletions += file.deletions;
        }
    }
    let mut list: Vec<Churn> = map.into_values().collect();
    list.sort_by(|a, b| b.commits.cmp(&a.commits).then((b.additions + b.deletions).cmp(&(a.additions + a.deletions))));
    list.truncate(15);
    list
}

fn months(commits: &[Commit]) -> Vec<Month> {
    let mut map: BTreeMap<String, Month> = BTreeMap::new();
    for commit in commits {
        let month = commit.date.get(..7).unwrap_or_default().to_owned();
        let entry = map.entry(month.clone()).or_insert_with(|| Month { month, ..Default::default() });
        entry.commits += 1;
        entry.additions += commit.additions();
        entry.deletions += commit.deletions();
    }
    map.into_values().collect()
}

// ---------------------------------------------------------------- progression

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub key: String,
    pub total: u32,
    pub done: u32,
    pub doing: u32,
    pub todo: u32,
    /// Une tâche en cours compte pour moitié.
    pub percent: f64,
}

impl Progress {
    fn add(&mut self, status: TaskStatus) {
        self.total += 1;
        match status {
            TaskStatus::Done => self.done += 1,
            TaskStatus::Doing => self.doing += 1,
            TaskStatus::Todo => self.todo += 1,
        }
        self.percent = if self.total == 0 {
            0.0
        } else {
            ((self.done as f64 + self.doing as f64 * 0.5) / self.total as f64 * 1000.0).round() / 10.0
        };
    }
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProgressReport {
    pub global: Progress,
    pub areas: Vec<Progress>,
    pub groups: Vec<Progress>,
}

pub fn progress(project: &Project, tasks: &[Task]) -> ProgressReport {
    let mut report = ProgressReport { global: Progress { key: "global".into(), ..Default::default() }, ..Default::default() };
    // Ordre des parties : celui du projet, puis « other ».
    let mut area_order: Vec<String> = project.areas.iter().map(|a| a.id.clone()).collect();
    area_order.push("other".into());
    let mut areas: HashMap<String, Progress> = HashMap::new();
    let mut groups: Vec<Progress> = Vec::new();

    for task in tasks {
        report.global.add(task.status);
        areas.entry(task.area.clone()).or_insert_with(|| Progress { key: task.area.clone(), ..Default::default() }).add(task.status);
        let group = if task.group.is_empty() { "Sans étape" } else { task.group.as_str() };
        match groups.iter_mut().find(|g| g.key == group) {
            Some(g) => g.add(task.status),
            None => {
                let mut g = Progress { key: group.into(), ..Default::default() };
                g.add(task.status);
                groups.push(g);
            }
        }
    }
    report.areas = area_order.into_iter().filter_map(|id| areas.remove(&id)).collect();
    report.areas.extend(areas.into_values());
    report.groups = groups;
    report
}

/// Références de type `ABC-12` présentes dans un texte, en majuscules.
pub fn references(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut found = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let start = i;
        while i < chars.len() && chars[i].is_ascii_alphabetic() {
            i += 1;
        }
        let letters = i - start;
        let boundary = start == 0 || !chars[start - 1].is_ascii_alphanumeric();
        if letters > 0 && boundary && i + 1 < chars.len() && chars[i] == '-' && chars[i + 1].is_ascii_digit() {
            let mut j = i + 1;
            while j < chars.len() && chars[j].is_ascii_digit() {
                j += 1;
            }
            if j == chars.len() || !chars[j].is_ascii_alphanumeric() {
                found.push(chars[start..j].iter().collect::<String>().to_uppercase());
            }
            i = j;
            continue;
        }
        if letters == 0 {
            i += 1;
        }
    }
    found
}

/// Commits qui citent une référence de la tâche (`US-04`, `T-019`…), par tâche.
pub fn linked_commits(tasks: &[Task], commits: &[Commit]) -> HashMap<String, Vec<String>> {
    let mut by_ref: HashMap<String, Vec<&str>> = HashMap::new();
    for commit in commits {
        for reference in references(&commit.subject) {
            by_ref.entry(reference).or_default().push(&commit.hash);
        }
    }
    tasks
        .iter()
        .map(|task| {
            let mut hashes: Vec<String> = Vec::new();
            for reference in task.refs.iter().chain(std::iter::once(&task.id)) {
                for hash in by_ref.get(&reference.to_uppercase()).into_iter().flatten() {
                    if !hashes.iter().any(|h| h == hash) {
                        hashes.push((*hash).to_owned());
                    }
                }
            }
            (task.id.clone(), hashes)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn references_reads_story_and_card_codes() {
        assert_eq!(references("feat/US-04: écran (T-019, t-20)"), vec!["US-04", "T-019", "T-20"]);
        assert!(references("utf-8 sha256-abc x-1y").iter().all(|r| r != "SHA256-ABC"));
    }

    #[test]
    fn streaks_count_consecutive_days() {
        let d = |s: &str| NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap();
        let days = [d("2026-12-01"), d("2026-12-02"), d("2026-12-03"), d("2026-12-10"), d("2026-12-11")];
        assert_eq!(streaks(&days, d("2026-12-12")), (2, 3));
        assert_eq!(streaks(&days, d("2026-12-20")), (0, 3));
    }

    #[test]
    fn counts_last_line_without_newline() {
        assert_eq!(count_lines(b"a\nb"), 2);
        assert_eq!(count_lines(b"a\nb\n"), 2);
        assert_eq!(count_lines(b""), 0);
    }
}
