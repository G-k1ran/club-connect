package com.clubconnect.discovery;

import org.junit.jupiter.api.Test;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class RecommendationsTest {
    @Test
    void categoryOutweighsTitleAndDescriptionAndExplainsMatch() {
        UUID club=UUID.randomUUID();
        var item=new DiscoveryController.Result("club",club,club,"Robotics studio","Technical","Build sensors and robots");
        var recommendation=DiscoveryController.score(item,DiscoveryController.terms("technical, robotics and sensors"));
        assertEquals(9,recommendation.score());
        assertTrue(recommendation.reason().contains("technical"));
        assertTrue(recommendation.reason().contains("robotics"));
    }

    @Test
    void absenceOfProfileDoesNotInventMatchingIntents() {
        var item=new DiscoveryController.Result("event",UUID.randomUUID(),UUID.randomUUID(),"Campus coding","Technical","Coding in teams");
        var result=DiscoveryController.score(item,DiscoveryController.terms(""));
        assertEquals(0,result.score());
        assertEquals("Explore this available campus opportunity.",result.reason());
    }
}
