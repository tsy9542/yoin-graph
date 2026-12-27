import {learn} from './preference.js?v=64'
import {graph} from './network.js?v=64'
self.onmessage=({data})=>self.postMessage(learn(graph.nodes,data.votes,data.consent))
