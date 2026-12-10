FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY .mvn .mvn
COPY backend backend
RUN mvn -s .mvn/settings.xml -B -ntp -f backend/pom.xml -DskipTests package
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /workspace/backend/target/club-connect-2.0.0-SNAPSHOT.jar app.jar
RUN mkdir -p /app/data/uploads && chown -R 10001:10001 /app/data
USER 10001:10001
EXPOSE 8090
ENTRYPOINT ["java","-jar","app.jar"]
