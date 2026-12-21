# MARK_5.19A Python source analysis

## Setup and use

Python scans use the standard library parser. The tested interpreter is CPython 3.10.0. RepOrbis looks for python on Windows and python3 elsewhere. To select a different installation, set REPORBIS_PYTHON to the interpreter executable before starting the API. No Python web framework needs to be installed for scanning.

1. Analyze public repository URLs in Account. A repository with a readable revision can supply Python code without a root package.json.
2. In **Files**, select a .py file to see declarations and possible import paths. Single-file inspection accepts up to 64 KiB.
3. In **Code graph**, use **HTTP routes** for Express, FastAPI and Flask registrations. Use **Calls**, **Call candidates** and **Imports** to distinguish the evidence. Both folder and network layouts support mixed-language repositories.
4. In **Workspace**, build the graph and open **Services → Request flows**. Select a JavaScript function with a literal relative fetch path. A unique matching Python route can lead to a handler and then to Python functions in other files. Disable candidate links to inspect direct calls alone.

## How to read a link

Python declarations include sync and async functions, classes, methods, lambdas and comprehension scopes. The scanner matches unique local functions and selected imports, including aliases, relative imports and modules under a conventional src directory. Calls through self and decorated definitions are tentative. Duplicate bindings, unavailable modules and unresolved wildcard imports can prevent matches. The scanner does not load project settings or install dependencies.

Supported routes use a directly constructed FastAPI or Flask app with literal method decorators. Flask route registrations can specify a literal methods list or tuple. Simple FastAPI braces and Flask angle brackets normalize to the segment syntax used by [request flows](flow.md). Multiple matching registrations withhold a request link. The route and handler are candidates. Source links remain pinned to the original code.

Python clients, arbitrary path converters, router mounting, re-exports, dynamic dispatch, Python package version resolution and cross-process execution remain outside this pass. An unresolved count includes built-ins and third-party functions. A reported import or call is a static observation and cannot prove runtime behavior.

## Execution and limits

The API sends verified UTF-8 source to a separate Python process on standard input. Isolated mode, disabled site initialization and disabled bytecode writes keep the worker independent of the scanned project. The worker parses source with ast and never imports or executes repository modules. It returns graph metadata. The subprocess has a 15-second timeout and an 8 MiB output bound.

Python shares the [graph limits](models.md) with JavaScript and TypeScript. Python nodes follow the JS/TS pass and use the remaining graph capacity. Unsupported syntax is listed under parse failures. If Python cannot start or stops, the API marks its files unavailable, retains the other language results and avoids caching that failed graph. The new cache profile invalidates older graph entries.

[Validation, sample inputs and reproduction](../../validation/mark-5/python.md)
