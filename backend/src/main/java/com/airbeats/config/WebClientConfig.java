package com.airbeats.config;

import io.netty.channel.ChannelOption;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.ExchangeStrategies;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;

import java.time.Duration;

@Configuration
public class WebClientConfig {

    private static final int MAX_IN_MEMORY_BYTES = 2560 * 1024;

    @Bean(name = "spotifyAuthWebClient")
    public WebClient spotifyAuthWebClient(
            @Value("${app.spotify.token-url:https://accounts.spotify.com/api/token}") String tokenUrl) {
        return buildSafeWebClient(tokenUrl);
    }

    @Bean(name = "spotifyApiWebClient")
    public WebClient spotifyApiWebClient(
            @Value("${app.spotify.api-base-url:https://api.spotify.com/v1}") String apiBaseUrl) {
        return buildSafeWebClient(apiBaseUrl);
    }

    @Bean(name = "youtubeWebClient")
    public WebClient youtubeWebClient() {
        return buildSafeWebClient("https://www.youtube.com");
    }

    @Bean(name = "saavnWebClient")
    public WebClient saavnWebClient() {
        return buildSafeWebClient("https://www.jiosaavn.com");
    }

    @Bean(name = "audiusWebClient")
    public WebClient audiusWebClient() {
        return buildSafeWebClient("https://api.audius.co");
    }

    @Bean(name = "itunesWebClient")
    public WebClient itunesWebClient() {
        return buildSafeWebClient("https://itunes.apple.com");
    }

    @Bean(name = "deezerWebClient")
    public WebClient deezerWebClient() {
        return buildSafeWebClient("https://api.deezer.com");
    }

    @Bean(name = "safeStreamInspectWebClient")
    public WebClient safeStreamInspectWebClient() {
        return buildSafeWebClient("");
    }

    private WebClient buildSafeWebClient(String baseUrl) {
        ExchangeStrategies strategies = ExchangeStrategies.builder()
                .codecs(cfg -> cfg.defaultCodecs().maxInMemorySize(MAX_IN_MEMORY_BYTES))
                .build();

        WebClient.Builder builder = WebClient.builder()
                .exchangeStrategies(strategies)
                .clientConnector(new ReactorClientHttpConnector(buildHttpClient()));
        if (baseUrl != null && !baseUrl.isEmpty()) {
            builder.baseUrl(baseUrl);
        }
        return builder.build();
    }

    private HttpClient buildHttpClient() {
        return HttpClient.create()
                // Never follow arbitrary redirect chains automatically.
                .followRedirect(false)
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 4000)
                .responseTimeout(Duration.ofSeconds(6));
    }
}
