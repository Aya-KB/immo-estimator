import json
p = 'package.json'
d = json.load(open(p))
d['overrides'] = {'rollup': 'npm:@rollup/wasm-node@4', 'esbuild': 'npm:esbuild-wasm@0.21.5'}
json.dump(d, open(p, 'w'), indent=2)
print('overrides ajoutes :', d['overrides'])
