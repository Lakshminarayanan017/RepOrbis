"""Static Python graph worker. Only the JSON envelope crosses the process boundary."""

import ast
import json
import re
import sys
from collections import defaultdict

data = json.load(sys.stdin)
out = {
    "nodes": [],
    "edges": [],
    "invalid": [],
    "imports": [],
    "omitted": 0,
    "unresolvedCalls": 0,
    "unresolvedImports": 0,
    "reasons": {},
    "scopes": {},
}
modules = defaultdict(set)
trees = {}
roots = {}
ids = {}
scopes = {}
functions = (ast.FunctionDef, ast.AsyncFunctionDef)
frameworks = {"fastapi.FastAPI", "flask.Flask"}
verbs = {"get", "post", "put", "delete", "patch", "head", "options"}
for path in data["paths"]:
    if not path.lower().endswith(".py"):
        continue
    mod = path[:-3].replace("/", ".")
    mod = mod.removesuffix(".__init__")
    modules[mod].add(path)
    if mod.startswith("src."):
        modules[mod[4:]].add(path)


def add(kind, name, line):
    if len(out["nodes"]) >= data["nodeLimit"]:
        out["omitted"] += 1
        return None
    i = len(out["nodes"])
    out["nodes"].append(
        {"id": i, "kind": kind, "name": name[:160], "file": path, "line": line}
    )
    return i


def edge(a, b, kind, line):
    if a is None or b is None or len(out["edges"]) >= data["edgeLimit"]:
        out["omitted"] += 1
        return
    out["edges"].append({"from": a, "to": b, "line": line, "kind": kind})


def unique(items):
    return next(iter(items)) if len(items) == 1 else None


def module_for(name, level=0):
    if not level:
        return unique(modules.get(name, ()))
    parts = path.split("/")[:-1]
    if len(parts) < level:
        return None
    key = "/".join(parts[: len(parts) - level + 1] + (name.split(".") if name else []))
    possible = [p for p in (key + ".py", key + "/__init__.py") if p in known]
    return unique(possible)


known = set(data["paths"])
for file in data["files"]:
    path = file["path"]
    try:
        trees[path] = ast.parse(file["text"])
    except (SyntaxError, RecursionError, ValueError, OverflowError):
        out["invalid"].append(path)
        continue
    roots[path] = add("file", path.split("/")[-1], 1)


exports = {}
for path, tree in trees.items():
    # A wildcard is safe to narrow only with one literal export list.
    uses = [n for n in ast.walk(tree) if isinstance(n, ast.Name) and n.id == "__all__"]
    if len(uses) == 1:
        for stmt in tree.body:
            if (
                isinstance(stmt, ast.Assign)
                and stmt.targets == uses
                and isinstance(stmt.value, (ast.List, ast.Tuple))
                and all(
                    isinstance(x, ast.Constant) and isinstance(x.value, str)
                    for x in stmt.value.elts
                )
            ):
                exports[path] = {x.value for x in stmt.value.elts}


class Scope(ast.NodeVisitor):
    def __init__(self, node, parent=None):
        self.node = node
        self.parent = parent
        self.names = defaultdict(list)
        self.star = False
        self.calls = []
        self.owner = roots[path] if parent is None else ids[node]
        scopes[node] = self
        if isinstance(node, functions + (ast.Lambda,)):
            for arg in ast.walk(node.args):
                if isinstance(arg, ast.arg):
                    self.names[arg.arg].append(None)
        if isinstance(node, ast.Lambda):
            self.visit(node.body)
        elif isinstance(
            node, (ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp)
        ):
            for gen in node.generators:
                self.visit(gen.target)
                self.visit(gen.iter)
                for condition in gen.ifs:
                    self.visit(condition)
            if isinstance(node, ast.DictComp):
                self.visit(node.key)
                self.visit(node.value)
            else:
                self.visit(node.elt)
        else:
            for stmt in node.body:
                self.visit(stmt)

    def lookup(self, name):
        if self.star:
            return None
        if name in self.names:
            return unique(self.names[name])
        parent = self.parent
        while parent and isinstance(parent.node, ast.ClassDef):
            parent = parent.parent
        if parent:
            return parent.lookup(name)
        return None

    def visit_Name(self, n):
        if isinstance(n.ctx, (ast.Store, ast.Del)):
            self.names[n.id].append(None)

    def visit_Global(self, n):
        for name in n.names:
            self.names[name].append(None)

    visit_Nonlocal = visit_Global

    def visit_ExceptHandler(self, n):
        if n.name:
            self.names[n.name].append(None)
        self.generic_visit(n)

    def visit_MatchAs(self, n):
        if n.name:
            self.names[n.name].append(None)
        self.generic_visit(n)

    def visit_Assign(self, n):
        if len(n.targets) == 1 and isinstance(n.targets[0], ast.Name):
            self.names[n.targets[0].id].append(n.value)
            self.visit(n.value)
        else:
            self.generic_visit(n)

    def visit_FunctionDef(self, n):
        kind = (
            "class"
            if isinstance(n, ast.ClassDef)
            else ("method" if isinstance(self.node, ast.ClassDef) else "function")
        )
        ids[n] = add(kind, n.name, n.lineno)
        self.names[n.name].append(n)
        edge(self.owner, ids[n], "defines", n.lineno)
        Scope(n, self)

    visit_AsyncFunctionDef = visit_FunctionDef
    visit_ClassDef = visit_FunctionDef

    def visit_Import(self, n):
        for alias in n.names:
            direct = isinstance(n, ast.Import)
            level = 0 if direct else n.level
            base = alias.name if direct else n.module or ""
            dest = module_for(base, level)
            symbol = None if direct else alias.name
            if not direct and not base:
                dest = module_for(alias.name, level)
                symbol = None
            if alias.name == "*":
                if dest not in exports:
                    self.star = True
                else:
                    for exported in exports[dest]:
                        self.names[exported].append(None)
            binding = alias.asname or (
                alias.name.split(".")[0] if direct else alias.name
            )
            external = (
                not level
                and base.split(".")[0] in ("fastapi", "flask")
                and not modules.get(base.split(".")[0])
            )
            value = (dest, symbol, base if external else "")
            if direct and "." in base and not alias.asname:
                value = None
            self.names[binding].append(value)
            if dest in roots:
                edge(roots[path], roots[dest], "imports", n.lineno)
            else:
                out["unresolvedImports"] += 1
            if data.get("outline") and len(out["imports"]) < 201:
                out["imports"].append(
                    {
                        "line": n.lineno,
                        "specifier": ("." * level + (base or alias.name))[:160],
                        "candidates": [dest] if dest else [],
                    }
                )

    visit_ImportFrom = visit_Import

    def visit_Call(self, n):
        self.calls.append(n)
        self.generic_visit(n)

    # Keep callback calls separate. Containment does not imply invocation.
    def visit_Lambda(self, n):
        label = f"{type(n).__name__} @{n.lineno}.{n.col_offset + 1}"
        ids[n] = add("callback", label, n.lineno)
        edge(self.owner, ids[n], "defines", n.lineno)
        Scope(n, self)

    visit_ListComp = visit_SetComp = visit_DictComp = visit_GeneratorExp = visit_Lambda


def framework(scope, value):
    if not isinstance(value, ast.Call):
        return
    f = value.func
    if isinstance(f, ast.Name):
        binding = scope.lookup(f.id)
        attr = None
    elif isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name):
        binding = scope.lookup(f.value.id)
        attr = f.attr
    else:
        return
    if isinstance(binding, tuple) and binding[2] and bool(binding[1]) != bool(attr):
        name = binding[2] + "." + (attr or binding[1])
        if name in frameworks:
            return name


def register(scope, fn):
    for deco in fn.decorator_list:
        if not isinstance(deco, ast.Call) or not isinstance(deco.func, ast.Attribute):
            continue
        obj = deco.func.value
        if not isinstance(obj, ast.Name) or not deco.args:
            continue
        kind = framework(scope, scope.lookup(obj.id))
        arg = deco.args[0]
        if (
            not kind
            or not isinstance(arg, ast.Constant)
            or not isinstance(arg.value, str)
        ):
            continue
        url = arg.value
        pattern = (
            r"\{([a-zA-Z_]\w*)\}" if kind == "fastapi.FastAPI" else r"<([a-zA-Z_]\w*)>"
        )
        url = "/".join(
            ":" + m[1] if (m := re.fullmatch(pattern, p)) else p for p in url.split("/")
        )
        if not re.fullmatch(r"/(?!/)[a-zA-Z0-9_./:-]{0,139}", url) or ":" in arg.value:
            continue
        op = deco.func.attr
        methods = [op] if op in verbs else []
        if op == "route" and kind == "flask.Flask":
            methods = ["get"]
            for kw in deco.keywords:
                if kw.arg is None:
                    methods = []
                    break
                if kw.arg == "methods":
                    methods = (
                        [
                            e.value.lower()
                            for e in kw.value.elts
                            if isinstance(e, ast.Constant) and isinstance(e.value, str)
                        ]
                        if isinstance(kw.value, (ast.Tuple, ast.List))
                        else []
                    )
        for verb in sorted(set(methods) & verbs):
            endpoint = add("route", verb.upper() + " " + url, deco.lineno)
            edge(scope.owner, endpoint, "route candidate", deco.lineno)
            edge(endpoint, ids[fn], "handler candidate", deco.lineno)


def resolve(scope, f):
    if isinstance(f, ast.Name):
        val = scope.lookup(f.id)
        if isinstance(val, functions):
            return val
        if isinstance(val, tuple) and val[0] in trees and val[1]:
            return scopes[trees[val[0]]].lookup(val[1])
    if isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name):
        if (
            scope.parent
            and isinstance(scope.parent.node, ast.ClassDef)
            and isinstance(scope.node, functions)
            and not scope.node.decorator_list
            and f.value.id == "self"
            and len(scope.names["self"]) == 1
            and scope.node.args.args
            and scope.node.args.args[0].arg == "self"
        ):
            return unique(scope.parent.names.get(f.attr, ()))
        val = scope.lookup(f.value.id)
        if isinstance(val, tuple) and val[0] in trees and val[1] is None:
            return scopes[trees[val[0]]].lookup(f.attr)


for path, tree in trees.items():
    Scope(tree)
for node, scope in scopes.items():
    path = out["nodes"][scope.owner]["file"] if scope.owner is not None else None
    if not path:
        continue
    if isinstance(node, functions) and isinstance(scope.parent.node, ast.Module):
        register(scope.parent, node)
    if not scope.calls:
        continue
    stats = out["scopes"].setdefault("Python", {"resolved": 0, "unresolved": 0})
    for call in scope.calls:
        target = resolve(scope, call.func)
        if isinstance(target, functions) and ids.get(target) is not None:
            candidate = (
                bool(target.decorator_list)
                or out["nodes"][ids[target]]["kind"] == "method"
            )
            edge(
                scope.owner,
                ids[target],
                "call candidate" if candidate else "calls",
                call.lineno,
            )
            stats["resolved"] += 1
        else:
            stats["unresolved"] += 1
            out["unresolvedCalls"] += 1
            reason = out["reasons"].setdefault(
                "Python call without unique target", {"count": 0, "examples": []}
            )
            reason["count"] += 1
            if len(reason["examples"]) < 3:
                reason["examples"].append({"file": path, "line": call.lineno})
json.dump(out, sys.stdout, ensure_ascii=True, separators=(",", ":"))
