# Multi-stage build for AirBeats Spring Boot Backend (Java 21)
FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn dependency:go-offline -B
COPY src ./src
RUN mvn clean package -DskipTests -B

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
RUN groupadd -r airbeats && useradd -r -g airbeats airbeats
COPY --from=build /app/target/airbeats-backend-*.jar app.jar
RUN chown airbeats:airbeats app.jar
USER airbeats
EXPOSE 8080
ENTRYPOINT ["java", "-XX:+UseG1GC", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
