"""Prefix trie for address autocomplete in the checkout screen."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class _Node:
    children: dict[str, "_Node"] = field(default_factory=dict)
    display: str | None = None
    popularity: int = 0


class AddressTrie:
    """Stores address lines; suggests the most popular ones for a typed prefix.

    Matching ignores case and repeated spaces. Suggestions keep the original
    spelling of the address as it was first inserted.
    """

    def __init__(self) -> None:
        self._root = _Node()
        self._size = 0

    @staticmethod
    def _key(text: str) -> str:
        return " ".join(text.lower().split())

    def insert(self, address: str, popularity: int = 1) -> None:
        node = self._root
        for ch in self._key(address):
            node = node.children.setdefault(ch, _Node())
        if node.display is None:
            node.display = address.strip()
            self._size += 1
        node.popularity += popularity

    def __len__(self) -> int:
        return self._size

    def __contains__(self, address: object) -> bool:
        if not isinstance(address, str):
            return False
        node = self._find(self._key(address))
        return node is not None and node.display is not None

    def _find(self, key: str) -> _Node | None:
        node = self._root
        for ch in key:
            node = node.children.get(ch)
            if node is None:
                return None
        return node

    def _collect(self, node: _Node, out: list[tuple[int, str]]) -> None:
        if node.display is not None:
            out.append((node.popularity, node.display))
            return
        for child in node.children.values():
            self._collect(child, out)

    def suggest(self, prefix: str, limit: int = 5) -> list[str]:
        """Addresses starting with `prefix`, most popular first, then A-Z."""
        start = self._find(self._key(prefix))
        if start is None:
            return []
        found: list[tuple[int, str]] = []
        self._collect(start, found)
        found.sort(key=lambda item: (-item[0], item[1]))
        return [display for _, display in found[:limit]]

    def count_with_prefix(self, prefix: str) -> int:
        start = self._find(self._key(prefix))
        if start is None:
            return 0
        found: list[tuple[int, str]] = []
        self._collect(start, found)
        return len(found)
