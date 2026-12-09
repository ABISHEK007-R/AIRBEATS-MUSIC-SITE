package com.airbeats.config;

import io.netty.channel.ChannelOption;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;

import java.time.Duration;

@Configuration
public class WebClientConfig {

    @Bean(name = "spotifyAuthWebClient")
    public WebClient spotifyAuthWebClient(
            @Value("${app.spotify.token-url:https://accounts.spotify.com/api/token}") String tokenUrl) {
        return WebClient.builder()
                .baseUrl(tokenUrl)
                .clientConnector(new ReactorClientHttpConnector(buildHttpClient()))
                .build();
    }

    @Bean(name = "spotifyApiWebClient")
    public WebClient spotifyApiWebClient(
            @Value("${app.spotify.api-base-url:https://api.spotify.com/v1}") String apiBaseUrl) {
        return WebClient.builder()
                .baseUrl(apiBaseUrl)
                .clientConnector(new ReactorClientHttpConnector(buildHttpClient()))
                .build();
    }

    private HttpClient buildHttpClient() {
        return HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 4000)
                .responseTimeout(Duration.ofSeconds(6));
    }
}
