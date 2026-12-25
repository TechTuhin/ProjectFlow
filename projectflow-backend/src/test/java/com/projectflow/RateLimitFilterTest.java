package com.projectflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.common.RateLimitFilter;
import com.projectflow.config.AppProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitFilterTest {

    @Test
    void enforcesAuthEndpointRateLimit() throws Exception {
        AppProperties props = new AppProperties();
        props.getRateLimit().setEnabled(true);
        props.getRateLimit().setAuthRequestsPerMinute(2);
        props.getRateLimit().setRequestsPerMinute(100);

        RateLimitFilter filter = new RateLimitFilter(props, new ObjectMapper().findAndRegisterModules());

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/auth/register/organization");
            req.setRemoteAddr("10.0.0.42");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(200);
        }

        MockHttpServletRequest third = new MockHttpServletRequest("POST", "/api/v1/auth/register/organization");
        third.setRemoteAddr("10.0.0.42");
        MockHttpServletResponse thirdRes = new MockHttpServletResponse();
        filter.doFilter(third, thirdRes, new MockFilterChain());
        assertThat(thirdRes.getStatus()).isEqualTo(429);
    }
}
