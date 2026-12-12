'use strict';
// Test-only read-model fixtures. Production reads authenticated backend records.
function fixture({registered=true,qualified=true,identity='7',milestones=null}={}){
 const balances=Object.fromEntries(['USD','NGN'].map(c=>[c,{pending_minor:0,available_minor:0,reserved_minor:0,withdrawable_minor:0}]));
 return {enabled:true,identity,eligibility:{registered,qualified,eligible:registered&&qualified,registration_free:true},links:identity?require('../lib/dashboard-data').productLinks(identity):null,referrals:[],counts:{direct:0,indirect:0,qualified:0},totals:[],commissions:[],reference_history:[],wallet:identity?{balances,requests:[]}:null,milestones,policy:require('../lib/affiliate-framework').disclosure()};
}
module.exports={fixture};
