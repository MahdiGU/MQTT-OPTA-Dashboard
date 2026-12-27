package com.mahdi.poultrydashboard;

import static org.junit.Assert.*;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
public class CisternPolarityTest {
    private JSONObject sample(String profile, Object mask, boolean projected) throws Exception {
        JSONObject signals=new JSONObject().put("io_profile",profile).put("cistern_feedback",mask)
                .put("fan_feedback",18).put("cooling_pads",1).put("power_sources",2);
        JSONObject row=new JSONObject().put("i2",false).put("i3",false).put("i4",false)
                .put("i5",true).put("d0",true);
        if(projected){for(java.util.Iterator<String> it=signals.keys();it.hasNext();){String key=it.next();row.put(key,signals.get(key));}}
        else row.put("raw_payload",signals);
        return row;
    }

    @Test public void allLiveMasksInvertOnceForRealtimeAndPolling() throws Exception {
        for(String profile:new String[]{"field-io-v3","field-io-v4"}) for(int mask=0;mask<16;mask++) for(boolean projected:new boolean[]{false,true}) {
            JSONObject payload=new JSONObject(SupabaseClient.payloadFromLatestRow(sample(profile,mask,projected)));
            for(int index=0;index<4;index++)assertEquals(1-((mask>>index)&1),payload.getJSONObject("inputs").getInt(index==3?"C4":"I"+(index+2)));
            assertEquals(1-((mask>>3)&1),payload.getInt("cistern4"));
            assertEquals(mask,payload.getInt("cistern_feedback")); // Electrical evidence retained.
            assertEquals("low_is_full",payload.getString("cistern_input_mode"));
            assertEquals(1,payload.getJSONObject("inputs").getInt("I5"));
            assertEquals(1,payload.getJSONObject("outputs").getInt("D0"));
            assertEquals(18,payload.getInt("fan_feedback"));assertEquals(1,payload.getInt("cooling_pads"));assertEquals(2,payload.getInt("power_sources"));
        }
    }

    @Test public void historyUsesSameMeaningWithoutChangingStoredRows() throws Exception {
        for(int mask=0;mask<16;mask++) {
            JSONObject equipment=new JSONObject().put("io_profile","field-io-v4").put("cistern_feedback",mask).put("fan_feedback",18).put("cooling_pads",1);
            JSONObject row=new JSONObject().put("bucket_start","2026-12-25T10:00:00Z").put("equipment_last",equipment).put("i5_last",true);
            JSONObject point=SupabaseClient.payloadFromHistoryRows(new JSONArray().put(row)).getJSONObject(0);
            for(int index=0;index<4;index++)assertEquals(1-((mask>>index)&1),point.getInt(index==3?"C4":"I"+(index+2)));
            assertEquals(1,point.getInt("I5"));assertEquals(1,point.getInt("V2"));assertEquals(1,point.getInt("V5"));assertEquals(1,point.getInt("P1"));assertEquals(0,point.getInt("P2"));
            assertEquals(mask,equipment.getInt("cistern_feedback"));
        }
    }

    @Test public void invalidOrMissingExpansionNeverMeansFull() throws Exception {
        for(Object mask:new Object[]{JSONObject.NULL,-1,16,1.5,"0",true}) {
            JSONObject payload=new JSONObject(SupabaseClient.payloadFromLatestRow(sample("field-io-v4",mask,false)));
            for(String key:new String[]{"I2","I3","I4","C4"})assertTrue(payload.getJSONObject("inputs").isNull(key));
            assertTrue(payload.isNull("cistern4"));
            JSONObject row=new JSONObject().put("bucket_start","2026-12-25T10:00:00Z").put("equipment_last",new JSONObject().put("io_profile","field-io-v4").put("cistern_feedback",mask));
            JSONObject point=SupabaseClient.payloadFromHistoryRows(new JSONArray().put(row)).getJSONObject(0);
            for(String key:new String[]{"I2","I3","I4","C4"})assertTrue(point.isNull(key));
        }
        JSONObject missing=sample("field-io-v4",JSONObject.NULL,true);missing.remove("cistern_feedback");
        assertTrue(new JSONObject(SupabaseClient.payloadFromLatestRow(missing)).getJSONObject("inputs").isNull("I2"));
    }

    @Test public void threeCisternAndLegacyProfilesRemainExplicit() throws Exception {
        JSONObject three=new JSONObject(SupabaseClient.payloadFromLatestRow(sample("field-io-v2",0,false)));
        assertEquals(1,three.getJSONObject("inputs").getInt("I2"));assertTrue(three.isNull("cistern4"));
        JSONObject legacy=new JSONObject().put("i2",true).put("i3",false).put("i4",true);
        JSONObject payload=new JSONObject(SupabaseClient.payloadFromLatestRow(legacy));
        assertEquals(1,payload.getJSONObject("inputs").getInt("I2"));assertEquals(0,payload.getJSONObject("inputs").getInt("I3"));assertTrue(payload.isNull("cistern_input_mode"));
    }
}
