import { clues } from './weald-map.js';
export const LEVEL_STORY = {
  'crows-rest': { landing: '去村口揭下委托。北门锁着，沿村井西侧的石径去磨坊。' },
};
export const EVIDENCE_RECORDS = clues.map(({id,title,note}) => [id,{title,note}]);

