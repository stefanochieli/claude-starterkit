#!/usr/bin/env bash
set -euo pipefail
mkdir -p src test
echo '{"name":"cart","version":"1.0.0","scripts":{"test":"node --test"}}' > package.json
printf '# cart\n\n- Test: `node --test`\n' > CLAUDE.md
cat > src/cart.js <<'X'
exports.total = (items, discount = 0) => {
  const sum = items.reduce((s, i) => s + i.price * i.qty, 0);
  return Math.round(sum * (1 - discount) * 100) / 100;
};
X
cat > test/cart.test.js <<'X'
const { test } = require('node:test');
const assert = require('node:assert');
const { total } = require('../src/cart.js');

test('sums price by quantity', () => {
  assert.equal(total([{ price: 10, qty: 2 }, { price: 5, qty: 1 }]), 25);
});

test('applies the discount', () => {
  assert.equal(total([{ price: 100, qty: 1 }], 0.2), 80);
});
X
git init -q && git add -A && git -c user.name=t -c user.email=t@example.com commit -qm "Cart total"
# The uncommitted change is a correct feature with its own test.
cat >> src/cart.js <<'X'
exports.count = (items) => items.reduce((s, i) => s + i.qty, 0);
X
cat >> test/cart.test.js <<'X'

test('counts the items', () => {
  assert.equal(require('../src/cart.js').count([{ price: 1, qty: 2 }, { price: 1, qty: 3 }]), 5);
});
X
node --test > /dev/null
