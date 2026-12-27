import {learn} from './preference.js?v=65'
import {graph} from './network.js?v=65'
self.onmessage=({data})=>self.postMessage(learn(graph.nodes,data.votes,data.consent))
