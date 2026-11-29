package com.placeprep.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class InterviewEvaluationControllerTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final String valid = "{\"correctness\":72,\"clarity\":80,\"structure\":68,\"feedback\":\"Explain the trade-off with a specific example.\",\"strengths\":[\"Clear introduction\"],\"improvements\":[\"Add evidence\"]}";

    @Test void acceptsValidAndFencedModelJson() throws Exception {
        assertEquals(72, InterviewEvaluationController.parseEvaluation(mapper, valid).get("correctness").asInt());
        assertEquals(80, InterviewEvaluationController.parseEvaluation(mapper, "```json\n" + valid + "\n```").get("clarity").asInt());
    }
    @Test void rejectsInvalidOrFabricatedScoreShapes() {
        for (String value : new String[]{null, "not json", "{}", "[]", valid.replace("72", "172"), valid.replace("72", "-1"), valid.replace("72", "72.5"), valid.replace("72", "\"72\""), valid.replace("[\"Add evidence\"]", "[5]")}) {
            assertThrows(Exception.class, () -> InterviewEvaluationController.parseEvaluation(mapper, value));
        }
    }
    @Test void enforcesStrictSchemaAndClassifiesProviderFailures() {
        var schema = InterviewEvaluationController.evaluationFormat().getJsonSchema();
        assertTrue(schema.getStrict());
        assertEquals(false, schema.getSchema().get("additionalProperties"));
        assertEquals(6, ((java.util.List<?>) schema.getSchema().get("required")).size());
        assertEquals(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS,
                InterviewEvaluationController.failureStatus(new RuntimeException("HTTP 429 rate limit")));
        assertEquals(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                InterviewEvaluationController.failureStatus(new RuntimeException("wrapped", new RuntimeException("connection timed out"))));
        assertEquals(org.springframework.http.HttpStatus.BAD_GATEWAY,
                InterviewEvaluationController.failureStatus(new IllegalArgumentException("Invalid score")));
        assertFalse(InterviewEvaluationController.failureMessage(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS).isBlank());
    }
}
