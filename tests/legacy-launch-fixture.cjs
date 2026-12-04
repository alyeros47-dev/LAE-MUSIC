'use strict';
// Historical regression suites deliberately exercise administrator reactivation
// and previously granted first-200 entitlements. Never used by production.
async function legacyLaunch(pool){
 require('./ci-database.cjs').ciDatabase();
 await pool.query('UPDATE launch_controls SET affiliate_enabled=TRUE,offer_enabled=FALSE');
 await pool.query('UPDATE affiliate_pause_periods SET ends_at=NOW() WHERE ends_at IS NULL');
 const exists=await pool.query("SELECT 1 FROM pg_trigger WHERE tgname='fixture_historical_launch_grants' AND tgrelid='creators'::regclass");
 if(!exists.rowCount)await pool.query('CREATE TRIGGER fixture_historical_launch_grants AFTER INSERT ON creators FOR EACH ROW EXECUTE FUNCTION lae_allocate_artist_launch()');
}
module.exports={legacyLaunch};
