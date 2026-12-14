"""Road graph and shortest-path routing for riders.

Nodes are junction / locality names, edges are road segments with a length
in kilometres. Roads are two-way unless added with one_way=True.
"""
from __future__ import annotations

import heapq
from collections import defaultdict
from dataclasses import dataclass
from typing import Iterator


class NoRouteError(LookupError):
    """Raised when the target cannot be reached from the source."""


@dataclass(frozen=True)
class Route:
    stops: list[str]
    distance_km: float

    @property
    def hops(self) -> int:
        return max(len(self.stops) - 1, 0)


class RoadGraph:
    def __init__(self) -> None:
        self._adj: dict[str, dict[str, float]] = defaultdict(dict)

    def add_road(self, a: str, b: str, km: float, one_way: bool = False) -> None:
        if km < 0:
            raise ValueError("road length cannot be negative")
        self._keep_shorter(a, b, km)
        if not one_way:
            self._keep_shorter(b, a, km)
        else:
            self._adj.setdefault(b, {})

    def _keep_shorter(self, a: str, b: str, km: float) -> None:
        current = self._adj[a].get(b)
        if current is None or km < current:
            self._adj[a][b] = km

    def close_road(self, a: str, b: str) -> None:
        """Remove a segment in both directions (e.g. waterlogging)."""
        self._adj.get(a, {}).pop(b, None)
        self._adj.get(b, {}).pop(a, None)

    def neighbours(self, node: str) -> Iterator[tuple[str, float]]:
        yield from self._adj.get(node, {}).items()

    def __contains__(self, node: object) -> bool:
        return node in self._adj

    @property
    def nodes(self) -> list[str]:
        return sorted(self._adj)


def shortest_path(graph: RoadGraph, source: str, target: str) -> Route:
    """Dijkstra's algorithm. Returns the shortest route from source to target."""
    if source not in graph or target not in graph:
        raise NoRouteError(f"unknown location: {source if source not in graph else target}")
    dist: dict[str, float] = {source: 0.0}
    prev: dict[str, str] = {}
    done: set[str] = {source}
    heap: list[tuple[float, str]] = [(0.0, source)]
    while heap:
        d, node = heapq.heappop(heap)
        if node == target:
            break
        for nbr, km in graph.neighbours(node):
            if nbr in done:
                continue
            done.add(nbr)
            dist[nbr] = d + km
            prev[nbr] = node
            heapq.heappush(heap, (dist[nbr], nbr))
    if target not in dist:
        raise NoRouteError(f"no route from {source} to {target}")
    stops = [target]
    while stops[-1] != source:
        stops.append(prev[stops[-1]])
    stops.reverse()
    return Route(stops, round(dist[target], 3))
