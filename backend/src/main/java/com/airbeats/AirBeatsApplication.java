package com.airbeats;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class AirBeatsApplication {

    public static void main(String[] args) {
        SpringApplication.run(AirBeatsApplication.class, args);
    }
}
