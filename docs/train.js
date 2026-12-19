import {learn} from './preference.js'
import {graph} from './network.js'
self.onmessage=({data})=>self.postMessage(learn(graph.nodes,data.votes,data.consent))
