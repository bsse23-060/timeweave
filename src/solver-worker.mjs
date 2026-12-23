import {greedy,exact} from './solver.mjs';
self.onmessage=({data})=>{
 try{
  const {problem,budget}=data;
  self.postMessage({ok:true,results:{greedy:greedy(problem),exact:exact(problem,budget)}});
 }catch(e){self.postMessage({ok:false,error:e.message})}
};
