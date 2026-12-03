FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY shared/Domain/SystemCorteReconex.Domain.csproj shared/Domain/
COPY shared/Application/SystemCorteReconex.Application.csproj shared/Application/
COPY src/WebAdmin/SystemCorteReconex.WebAdmin.csproj src/WebAdmin/
RUN dotnet restore src/WebAdmin/SystemCorteReconex.WebAdmin.csproj
COPY shared/ shared/
COPY src/WebAdmin/ src/WebAdmin/
RUN dotnet publish src/WebAdmin/SystemCorteReconex.WebAdmin.csproj -c Release -o /app/publish

FROM nginx:alpine AS final
COPY --from=build /app/publish/wwwroot /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/conf.d/default.conf.template
COPY docker-entrypoint.sh /start.sh
RUN sed -i 's/\r$//' /start.sh /etc/nginx/conf.d/default.conf.template && chmod +x /start.sh

ENV API_BASE_URL=https://systemcortereconex-api.onrender.com/
EXPOSE 8080
ENTRYPOINT ["/start.sh"]
