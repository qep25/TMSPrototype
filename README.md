1)

& 'C:\Program Files\JetBrains\IntelliJ IDEA 2025.2.4\plugins\maven\lib\maven3\bin\mvn.cmd' -f backend/pom.xml package

2)

java -jar backend/target/tms-mock-api-0.1.0-SNAPSHOT.jar --spring.profiles.active=mock

3)

npm.cmd run dev:api