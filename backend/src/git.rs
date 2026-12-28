//! Lecture d'un dépôt git par la commande `git` : aucune commande n'écrit dans le dépôt.

use std::path::Path;
use std::process::Command;

use serde::Serialize;

const RECORD: char = '\u{1e}';
const FIELD: char = '\u{1f}';

/// Exécute `git` dans le dépôt et renvoie sa sortie standard.
pub fn run(repo: &Path, args: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .arg("-C")
        .arg(repo)
        .args(["-c", "core.quotepath=off", "-c", "color.ui=never"])
        .args(args)
        .env("GIT_OPTIONAL_LOCKS", "0") // `git status` ne doit pas toucher l'index.
        .output()
        .map_err(|error| format!("git introuvable : {error}"))?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_owned());
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

pub fn is_repository(path: &Path) -> bool {
    run(path, &["rev-parse", "--is-inside-work-tree"]).is_ok_and(|out| out.trim() == "true")
}

pub fn toplevel(path: &Path) -> Result<String, String> {
    run(path, &["rev-parse", "--show-toplevel"]).map(|out| out.trim().to_owned())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileChange {
    pub path: String,
    pub additions: u64,
    pub deletions: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Commit {
    pub hash: String,
    pub parents: Vec<String>,
    pub author: String,
    pub email: String,
    /// Date d'auteur ISO 8601, avec le fuseau de l'auteur.
    pub date: String,
    pub subject: String,
    pub refs: Vec<String>,
    #[serde(skip)]
    pub files: Vec<FileChange>,
}

impl Commit {
    pub fn additions(&self) -> u64 {
        self.files.iter().map(|file| file.additions).sum()
    }
    pub fn deletions(&self) -> u64 {
        self.files.iter().map(|file| file.deletions).sum()
    }
}

/// Tous les commits de toutes les branches, du plus récent au plus ancien.
pub fn commits(repo: &Path) -> Result<Vec<Commit>, String> {
    let format = "--format=%x1e%H%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%s%x1f%D";
    let out = match run(repo, &["log", "--all", "--date-order", "--numstat", format]) {
        Ok(out) => out,
        // Dépôt sans aucun commit.
        Err(error) if error.contains("does not have any commits") => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };
    Ok(out.split(RECORD).filter(|r| !r.trim().is_empty()).filter_map(parse_commit).collect())
}

fn parse_commit(record: &str) -> Option<Commit> {
    let mut lines = record.lines();
    let header = lines.next()?;
    let fields: Vec<&str> = header.split(FIELD).collect();
    if fields.len() < 7 {
        return None;
    }
    let files = lines.filter_map(parse_numstat).collect();
    Some(Commit {
        hash: fields[0].to_owned(),
        parents: fields[1].split_whitespace().map(str::to_owned).collect(),
        author: fields[2].to_owned(),
        email: fields[3].to_owned(),
        date: fields[4].to_owned(),
        subject: fields[5].to_owned(),
        refs: parse_refs(fields[6]),
        files,
    })
}

/// `12\t3\tchemin` ; les fichiers binaires (`-\t-`) comptent pour zéro ligne.
fn parse_numstat(line: &str) -> Option<FileChange> {
    let mut parts = line.splitn(3, '\t');
    let additions = parts.next()?;
    let deletions = parts.next()?;
    let path = parts.next()?;
    Some(FileChange {
        path: rename_target(path),
        additions: additions.parse().unwrap_or(0),
        deletions: deletions.parse().unwrap_or(0),
    })
}

/// `src/{a => b}/f.rs` ou `a => b` : garde le chemin d'arrivée.
fn rename_target(path: &str) -> String {
    if let (Some(open), Some(close)) = (path.find('{'), path.find('}')) {
        let inner = &path[open + 1..close];
        if let Some((_, to)) = inner.split_once(" => ") {
            return format!("{}{}{}", &path[..open], to, &path[close + 1..]).replace("//", "/");
        }
    }
    match path.split_once(" => ") {
        Some((_, to)) => to.to_owned(),
        None => path.to_owned(),
    }
}

fn parse_refs(decoration: &str) -> Vec<String> {
    decoration
        .split(", ")
        .map(|r| r.trim().trim_start_matches("HEAD -> ").to_owned())
        .filter(|r| !r.is_empty() && r != "HEAD" && !r.ends_with("/HEAD"))
        .collect()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitDetail {
    pub hash: String,
    pub parents: Vec<String>,
    pub author: String,
    pub email: String,
    pub date: String,
    pub committer: String,
    pub committed_at: String,
    pub subject: String,
    pub body: String,
    pub files: Vec<FileChange>,
}

pub fn commit_detail(repo: &Path, hash: &str) -> Result<CommitDetail, String> {
    if !hash.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Identifiant de commit invalide.".into());
    }
    let format = "--format=%H%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%cn%x1f%cI%x1f%s%x1f%b%x1e";
    let out = run(repo, &["show", "--numstat", "--first-parent", format, hash])?;
    let (header, numstat) = out.split_once(RECORD).unwrap_or((&out, ""));
    let f: Vec<&str> = header.split(FIELD).collect();
    if f.len() < 9 {
        return Err("Commit illisible.".into());
    }
    Ok(CommitDetail {
        hash: f[0].into(),
        parents: f[1].split_whitespace().map(str::to_owned).collect(),
        author: f[2].into(),
        email: f[3].into(),
        date: f[4].into(),
        committer: f[5].into(),
        committed_at: f[6].into(),
        subject: f[7].into(),
        body: f[8].trim().into(),
        files: numstat.lines().filter_map(parse_numstat).collect(),
    })
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WorkingTree {
    pub branch: Option<String>,
    pub upstream: Option<String>,
    pub ahead: u32,
    pub behind: u32,
    pub staged: u32,
    pub modified: u32,
    pub untracked: u32,
    pub conflicted: u32,
    pub files: Vec<WorkingFile>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkingFile {
    pub path: String,
    pub code: String,
}

pub fn working_tree(repo: &Path) -> Result<WorkingTree, String> {
    let out = run(repo, &["status", "--porcelain=v1", "--branch", "--untracked-files=all"])?;
    let mut tree = WorkingTree::default();
    for line in out.lines() {
        if let Some(branch) = line.strip_prefix("## ") {
            parse_branch_line(branch, &mut tree);
            continue;
        }
        if line.len() < 4 {
            continue;
        }
        let code = &line[..2];
        let (x, y) = (code.as_bytes()[0], code.as_bytes()[1]);
        match (x, y) {
            (b'?', b'?') => tree.untracked += 1,
            (b'U', _) | (_, b'U') | (b'A', b'A') | (b'D', b'D') => tree.conflicted += 1,
            _ => {
                if x != b' ' {
                    tree.staged += 1;
                }
                if y != b' ' {
                    tree.modified += 1;
                }
            }
        }
        tree.files.push(WorkingFile { path: rename_target(&line[3..]), code: code.to_owned() });
    }
    Ok(tree)
}

fn parse_branch_line(line: &str, tree: &mut WorkingTree) {
    let (names, counts) = match line.split_once(" [") {
        Some((names, rest)) => (names, rest.trim_end_matches(']')),
        None => (line, ""),
    };
    let names = names.trim_start_matches("No commits yet on ");
    match names.split_once("...") {
        Some((branch, upstream)) => {
            tree.branch = Some(branch.to_owned());
            tree.upstream = Some(upstream.to_owned());
        }
        None if names.starts_with("HEAD (no branch)") => {}
        None => tree.branch = Some(names.to_owned()),
    }
    for part in counts.split(", ") {
        // Sortie localisée possible : on lit le nombre en fin de segment.
        let number = part.rsplit(' ').next().and_then(|n| n.parse().ok()).unwrap_or(0);
        if part.starts_with("ahead") || part.starts_with("devant") {
            tree.ahead = number;
        } else if part.starts_with("behind") || part.starts_with("derrière") {
            tree.behind = number;
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Branch {
    pub name: String,
    pub is_remote: bool,
    pub is_current: bool,
    pub hash: String,
    pub date: String,
    pub subject: String,
    pub author: String,
    pub upstream: Option<String>,
    pub ahead: u32,
    pub behind: u32,
}

pub fn branches(repo: &Path) -> Result<Vec<Branch>, String> {
    let format = "--format=%(refname)%1f%(HEAD)%1f%(objectname)%1f%(authordate:iso-strict)%1f%(subject)%1f%(authorname)%1f%(upstream:short)%1f%(upstream:track,nobracket)";
    let format = format.replace("%1f", "\u{1f}");
    let out = run(repo, &["for-each-ref", &format, "--sort=-authordate", "refs/heads", "refs/remotes"])?;
    Ok(out
        .lines()
        .filter_map(|line| {
            let f: Vec<&str> = line.split(FIELD).collect();
            if f.len() < 8 || f[0].ends_with("/HEAD") {
                return None;
            }
            let (name, is_remote) = match f[0].strip_prefix("refs/heads/") {
                Some(name) => (name.to_owned(), false),
                None => (f[0].trim_start_matches("refs/remotes/").to_owned(), true),
            };
            let mut ahead = 0;
            let mut behind = 0;
            for part in f[7].split(", ") {
                let n = part.rsplit(' ').next().and_then(|n| n.parse().ok()).unwrap_or(0);
                if part.starts_with("ahead") {
                    ahead = n;
                } else if part.starts_with("behind") {
                    behind = n;
                }
            }
            Some(Branch {
                name,
                is_remote,
                is_current: f[1] == "*",
                hash: f[2].into(),
                date: f[3].into(),
                subject: f[4].into(),
                author: f[5].into(),
                upstream: (!f[6].is_empty()).then(|| f[6].to_owned()),
                ahead,
                behind,
            })
        })
        .collect())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub name: String,
    pub hash: String,
    pub date: String,
}

pub fn tags(repo: &Path) -> Result<Vec<Tag>, String> {
    let format = "--format=%(refname:short)\u{1f}%(objectname)\u{1f}%(creatordate:iso-strict)";
    let out = run(repo, &["for-each-ref", format, "--sort=-creatordate", "refs/tags"])?;
    Ok(out
        .lines()
        .filter_map(|line| {
            let f: Vec<&str> = line.split(FIELD).collect();
            (f.len() == 3).then(|| Tag { name: f[0].into(), hash: f[1].into(), date: f[2].into() })
        })
        .collect())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReflogEntry {
    pub hash: String,
    pub selector: String,
    pub date: String,
    pub message: String,
}

pub fn reflog(repo: &Path, limit: usize) -> Result<Vec<ReflogEntry>, String> {
    let limit = format!("-n{limit}");
    let format = "--format=%H\u{1f}%gd\u{1f}%gI\u{1f}%gs";
    let out = run(repo, &["reflog", "show", "--date=iso-strict", &limit, format]).unwrap_or_default();
    Ok(out
        .lines()
        .filter_map(|line| {
            let f: Vec<&str> = line.split(FIELD).collect();
            (f.len() == 4).then(|| ReflogEntry {
                hash: f[0].into(),
                selector: f[1].into(),
                date: f[2].into(),
                message: f[3].into(),
            })
        })
        .collect())
}

/// Adresse du dépôt distant, sans identifiants éventuels.
pub fn remote_url(repo: &Path) -> Option<String> {
    let url = run(repo, &["remote", "get-url", "origin"]).ok()?.trim().to_owned();
    if let Some((scheme, rest)) = url.split_once("://")
        && let Some((_, host)) = rest.split_once('@')
    {
        return Some(format!("{scheme}://{host}"));
    }
    Some(url)
}

pub fn tracked_files(repo: &Path) -> Result<Vec<String>, String> {
    let out = run(repo, &["ls-files", "-z"])?;
    Ok(out.split('\0').filter(|p| !p.is_empty()).map(str::to_owned).collect())
}

/// Empreintes bon marché de l'état du dépôt : l'historique (HEAD et refs) et l'arbre de travail.
pub fn fingerprints(repo: &Path) -> Result<(String, String), String> {
    let head = run(repo, &["rev-parse", "--symbolic-full-name", "HEAD"]).unwrap_or_default();
    let head_hash = run(repo, &["rev-parse", "HEAD"]).unwrap_or_default();
    let refs = run(repo, &["for-each-ref", "--format=%(refname) %(objectname)"])?;
    let status = run(repo, &["status", "--porcelain=v1", "--branch", "--untracked-files=all"])?;
    let mut mtimes = String::new();
    for line in status.lines().filter(|l| !l.starts_with("##") && l.len() > 3) {
        let path = repo.join(rename_target(&line[3..]));
        if let Ok(modified) = std::fs::metadata(&path).and_then(|m| m.modified()) {
            mtimes.push_str(&format!("{modified:?}"));
        }
    }
    Ok((
        crate::hash_text(&format!("{head}{head_hash}{refs}")),
        crate::hash_text(&format!("{status}{mtimes}")),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rename_target_keeps_destination() {
        assert_eq!(rename_target("src/{a => b}/f.rs"), "src/b/f.rs");
        assert_eq!(rename_target("old.rs => new.rs"), "new.rs");
        assert_eq!(rename_target("src/{ => sub}/f.rs"), "src/sub/f.rs");
    }

    #[test]
    fn branch_line_reads_upstream_and_counts() {
        let mut tree = WorkingTree::default();
        parse_branch_line("main...origin/main [ahead 2, behind 1]", &mut tree);
        assert_eq!(tree.branch.as_deref(), Some("main"));
        assert_eq!(tree.upstream.as_deref(), Some("origin/main"));
        assert_eq!((tree.ahead, tree.behind), (2, 1));
    }
}
