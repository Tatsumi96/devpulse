//! Placement des commits en colonnes pour dessiner le graphe git, ligne par ligne.

use serde::Serialize;

use crate::git::Commit;

/// Un trait entre deux colonnes, dans la moitié haute ou basse d'une ligne.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Edge {
    pub from: usize,
    pub to: usize,
    pub color: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub hash: String,
    pub subject: String,
    pub author: String,
    pub date: String,
    pub refs: Vec<String>,
    pub is_merge: bool,
    pub lane: usize,
    pub color: usize,
    /// Du haut de la ligne jusqu'au centre.
    pub up: Vec<Edge>,
    /// Du centre jusqu'au bas de la ligne.
    pub down: Vec<Edge>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Graph {
    pub rows: Vec<Row>,
    pub lanes: usize,
}

#[derive(Clone)]
struct Lane {
    expects: String,
    color: usize,
}

/// Les commits doivent être triés du plus récent au plus ancien (`--date-order`).
pub fn layout(commits: &[Commit]) -> Graph {
    let mut lanes: Vec<Option<Lane>> = Vec::new();
    let mut next_color = 0;
    let mut rows = Vec::with_capacity(commits.len());
    let mut widest = 0;

    for commit in commits {
        let before = lanes.clone();
        let mut new_color = || {
            next_color += 1;
            next_color - 1
        };

        // Colonne du commit : la première qui l'attend, sinon une colonne libre.
        let waiting: Vec<usize> = before
            .iter()
            .enumerate()
            .filter_map(|(i, l)| l.as_ref().filter(|l| l.expects == commit.hash).map(|_| i))
            .collect();
        let (lane, color) = match waiting.first() {
            Some(&i) => (i, before[i].as_ref().map_or(0, |l| l.color)),
            None => {
                let free = lanes.iter().position(Option::is_none).unwrap_or(lanes.len());
                (free, new_color())
            }
        };
        if lane == lanes.len() {
            lanes.push(None);
        }

        let up = before
            .iter()
            .enumerate()
            .filter_map(|(i, l)| {
                l.as_ref().map(|l| Edge {
                    from: i,
                    to: if l.expects == commit.hash { lane } else { i },
                    color: l.color,
                })
            })
            .collect();

        for &i in &waiting {
            lanes[i] = None;
        }

        let mut down = Vec::new();
        let mut created = Vec::new();
        let mut parents = commit.parents.iter();
        match parents.next() {
            Some(first) => lanes[lane] = Some(Lane { expects: first.clone(), color }),
            None => lanes[lane] = None,
        }
        for parent in parents {
            // Un parent déjà attendu ailleurs : la fusion rejoint sa colonne.
            if let Some(j) = lanes.iter().position(|l| l.as_ref().is_some_and(|l| &l.expects == parent)) {
                let color = lanes[j].as_ref().map_or(0, |l| l.color);
                down.push(Edge { from: lane, to: j, color });
                continue;
            }
            let free = lanes.iter().position(Option::is_none).unwrap_or(lanes.len());
            let color = new_color();
            if free == lanes.len() {
                lanes.push(None);
            }
            lanes[free] = Some(Lane { expects: parent.clone(), color });
            down.push(Edge { from: lane, to: free, color });
            created.push(free);
        }
        // Les autres colonnes ouvertes continuent tout droit.
        for (i, l) in lanes.iter().enumerate() {
            if let Some(l) = l
                && !created.contains(&i)
            {
                down.push(Edge { from: i, to: i, color: l.color });
            }
        }

        while matches!(lanes.last(), Some(None)) {
            lanes.pop();
        }
        widest = widest.max(before.len()).max(lane + 1).max(lanes.len());

        rows.push(Row {
            hash: commit.hash.clone(),
            subject: commit.subject.clone(),
            author: commit.author.clone(),
            date: commit.date.clone(),
            refs: commit.refs.clone(),
            is_merge: commit.parents.len() > 1,
            lane,
            color,
            up,
            down,
        });
    }

    Graph { rows, lanes: widest }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn commit(hash: &str, parents: &[&str]) -> Commit {
        Commit {
            hash: hash.into(),
            parents: parents.iter().map(|p| p.to_string()).collect(),
            author: String::new(),
            email: String::new(),
            date: String::new(),
            subject: String::new(),
            refs: Vec::new(),
            files: Vec::new(),
        }
    }

    #[test]
    fn linear_history_stays_in_one_lane() {
        let graph = layout(&[commit("c", &["b"]), commit("b", &["a"]), commit("a", &[])]);
        assert!(graph.rows.iter().all(|row| row.lane == 0));
        assert_eq!(graph.lanes, 1);
    }

    #[test]
    fn merge_opens_then_closes_a_second_lane() {
        // m fusionne f dans main ; f et b partent de a.
        let graph = layout(&[
            commit("m", &["b", "f"]),
            commit("f", &["a"]),
            commit("b", &["a"]),
            commit("a", &[]),
        ]);
        let lanes: Vec<usize> = graph.rows.iter().map(|r| r.lane).collect();
        assert_eq!(lanes, vec![0, 1, 0, 0]);
        assert!(graph.rows[0].down.iter().any(|e| e.from == 0 && e.to == 1));
        assert!(graph.rows[3].up.iter().any(|e| e.from == 1 && e.to == 0));
        assert_eq!(graph.lanes, 2);
    }
}
