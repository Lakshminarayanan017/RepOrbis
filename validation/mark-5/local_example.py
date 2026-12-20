"""Build two disposable Git repositories with a change in one consumer."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "mark-4"))
from prepare_fixtures import commit

root = Path(sys.argv[1])
commit(root / "orders", {
    "package.json": json.dumps({"name": "@example/orders", "version": "1.0.0", "types": "index.ts"}),
    "index.ts": "export interface Order { total: number; currency: string }",
}, "order contract")
client = root / "portal"
original = commit(client, {
    "package.json": json.dumps({"name": "checkout", "dependencies": {"@example/orders": "1.0.0"}}),
    "format.ts": "import type {Order} from '@example/orders';\nexport function format(o: Order) { return o.currency + o.total }",
    "cart.ts": "import type {Order} from '@example/orders';\nimport {format} from './format';\nexport function checkout(o: Order) { return format(o) }",
    "legacy.ts": "export function legacy(o: any) { return o.total }",
}, "original checkout")
commit(client, {
    "format.ts": "import type {Order} from '@example/orders';\nexport function format(o: Order) { return String(o.total) }",
}, "remove currency read")
print(original)
