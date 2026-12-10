package com.clubconnect;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@org.springframework.scheduling.annotation.EnableScheduling
@SpringBootApplication
public class ClubConnectApplication {
    public static void main(String[] args) {
        SpringApplication.run(ClubConnectApplication.class, args);
    }
}
