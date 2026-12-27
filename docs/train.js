import {learn} from './preference.js?v=66'
import {graph} from './network.js?v=66'
self.onmessage=({data})=>self.postMessage(learn(graph.nodes,data.votes,data.consent))
