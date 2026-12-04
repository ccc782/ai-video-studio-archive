import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { __mount, __pending, __audio } from '@edigent/motion';
import * as Mod from "D:/edigent-206/motion-test/Comp2.tsx";
const E = window.__EDG_MOTION__;
const Main = Mod.default || Mod.Main || Object.values(Mod).find(v => typeof v === 'function');
if (!Main) throw new Error('Comp.tsx 里没有 export default 的动画组件');
E.app = __mount({ Main, root: document.getElementById('root'), config: E.config, flushSync, createRoot });
E.pending = __pending; E.audio = __audio;
