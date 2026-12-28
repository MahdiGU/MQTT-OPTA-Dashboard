package com.mahdi.poultrydashboard;

import static org.junit.Assert.*;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, manifest=Config.NONE)
public class FeedHistoryTest {
    private JSONObject read(JSONObject equipment) throws Exception {
        JSONObject row=new JSONObject().put("bucket_start","2026-12-27T10:00:00Z").put("equipment_last",equipment);
        return SupabaseClient.payloadFromHistoryRows(new JSONArray().put(row)).getJSONObject(0);
    }
    @Test public void sharedLevelsReachEveryRowWithoutNewDatabaseFields() throws Exception {
        for(int mask=0;mask<16;mask++) {
            int repeated=mask*4369;
            JSONObject point=read(new JSONObject().put("io_profile","field-io-v4").put("feed_chains",repeated));
            for(int n=0;n<16;n++)assertEquals((mask>>(n%4))&1,point.getInt("F"+(n+1)));
        }
    }
    @Test public void invalidMissingOrUnidentifiedHistoryRemainsUnknown() throws Exception {
        for(Object value:new Object[]{JSONObject.NULL,-1,65536,1.2,"1",true}) {
            JSONObject point=read(new JSONObject().put("io_profile","field-io-v4").put("feed_chains",value));
            for(int n=1;n<=16;n++)assertTrue(point.isNull("F"+n));
        }
        assertTrue(read(new JSONObject().put("fan_feedback",255)).isNull("F1"));
        assertTrue(read(new JSONObject().put("feed_chains",65535)).isNull("F1"));
    }
    @Test public void explicitOldSimulationPreservesThreeLevelsAndUnknownFourth() throws Exception {
        JSONObject point=read(new JSONObject().put("feed_chains_mode","simulation").put("feed_chains",4095));
        for(int n=0;n<16;n++)if(n%4==3)assertTrue(point.isNull("F"+(n+1)));else assertEquals(1,point.getInt("F"+(n+1)));
    }
    @Test public void measurementTimestampIsUsedInsteadOfBucketBoundary() throws Exception {
        JSONObject row=new JSONObject().put("bucket_start","2026-12-27T10:00:00Z").put("last_recorded_at","2026-12-27T10:04:55Z");
        assertEquals(java.time.Instant.parse("2026-12-27T10:04:55Z").toEpochMilli(),SupabaseClient.payloadFromHistoryRows(new JSONArray().put(row)).getJSONObject(0).getLong("t"));
    }
}
