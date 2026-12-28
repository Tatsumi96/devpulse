"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { api } from "./api";

const POLL_MS = 2500;

/**
 * Suit l'empreinte du dépôt : quand un commit, un checkout ou une modification
 * de fichier survient, toutes les données du projet sont rechargées.
 */
export function useLiveProject(projectId: string) {
  const queryClient = useQueryClient();
  const previous = useRef<string | null>(null);
  const query = useQuery({
    queryKey: ["fingerprint", projectId],
    queryFn: () => api.fingerprint(projectId),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const value = query.data?.value;
  useEffect(() => {
    if (!value) return;
    if (previous.current !== null && previous.current !== value) {
      void queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] === "project" && q.queryKey[1] === projectId,
      });
    }
    previous.current = value;
  }, [value, projectId, queryClient]);

  return { isConnected: query.isSuccess && !query.isError, lastUpdate: query.dataUpdatedAt };
}

/** Clé de requête rattachée à un projet, rechargée par `useLiveProject`. */
export const projectKey = (projectId: string, ...rest: unknown[]) => ["project", projectId, ...rest];
