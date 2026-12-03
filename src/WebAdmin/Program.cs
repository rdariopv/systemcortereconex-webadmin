using Microsoft.AspNetCore.Components.Authorization;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using SystemCorteReconex.WebAdmin;
using SystemCorteReconex.WebAdmin.Services;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

var configuredApiUrl = builder.Configuration["ApiBaseUrl"];
var hostUri = new Uri(builder.HostEnvironment.BaseAddress);
var apiBaseUrl = string.IsNullOrWhiteSpace(configuredApiUrl) || configuredApiUrl.Equals("AUTO", StringComparison.OrdinalIgnoreCase)
    ? $"{hostUri.Scheme}://{hostUri.Host}:8081/"
    : (configuredApiUrl.EndsWith('/') ? configuredApiUrl : $"{configuredApiUrl}/");

builder.Services.AddAuthorizationCore();
builder.Services.AddScoped<JwtAuthStateProvider>();
builder.Services.AddScoped<AuthenticationStateProvider>(sp => sp.GetRequiredService<JwtAuthStateProvider>());
builder.Services.AddScoped<JwtAuthMessageHandler>();

builder.Services.AddScoped(sp =>
{
    var handler = sp.GetRequiredService<JwtAuthMessageHandler>();
    handler.InnerHandler = new HttpClientHandler();
    return new HttpClient(handler)
    {
        BaseAddress = new Uri(apiBaseUrl),
        Timeout = TimeSpan.FromMinutes(3)
    };
});

builder.Services.AddScoped<AdminApiClient>();

await builder.Build().RunAsync();
