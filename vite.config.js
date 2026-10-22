import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Scope the imported app's stylesheet so calendar layout rules remain independent.
const kitchenStyles={postcssPlugin:'scope-kitchen',Once(root){
  if(!/[\\/]kitchen[\\/](app[\\/]globals|src[\\/]self-hosted)\.css$/.test(root.source?.input.file||''))return;
  root.walkRules(rule=>{
    if(rule.parent?.type==='atrule'&&/keyframes$/.test(rule.parent.name))return;
    rule.selectors=rule.selectors.map(selector=>/^(?:html|body|:root)(?=$|[\s.:#[])/.test(selector)?selector.replace(/^(?:html|body|:root)/,'.kitchen-workspace'):`.kitchen-workspace ${selector}`);
  });
}};
export default defineConfig({plugins:[react()],css:{postcss:{plugins:[kitchenStyles]}},
  build:{outDir:'dist/client',target:'chrome80',sourcemap:false},
  server:{host:'127.0.0.1',port:5173,proxy:{'/api':'http://127.0.0.1:3001'}}});
