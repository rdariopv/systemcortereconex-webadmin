using System.Net.Http.Json;
using SystemCorteReconex.Application.DTOs;
using SystemCorteReconex.Domain.Enums;

namespace SystemCorteReconex.WebAdmin.Services;

public sealed class AdminApiClient
{
    private readonly HttpClient _http;

    public AdminApiClient(HttpClient http)
    {
        _http = http;
    }

    public async Task<LoginResponse?> LoginAsync(LoginRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/auth/login", request);
        if (!resp.IsSuccessStatusCode)
        {
            return null;
        }

        return await resp.Content.ReadFromJsonAsync<LoginResponse>();
    }

    // --- Sincronización SOAP e Itinero ---
    public async Task<IngestaCortesResponse?> EjecutarIngestaCortesAsync(IngestaCortesRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/sync/ingesta-cortes", request);
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadFromJsonAsync<IngestaCortesResponse>();
    }

    public async Task<SincronizacionReconexionesResponse?> SincronizarReconexionesAsync(int? periodo = null)
    {
        var url = periodo.HasValue ? $"api/sync/reconexiones?periodo={periodo}" : "api/sync/reconexiones";
        var resp = await _http.PostAsync(url, null);
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadFromJsonAsync<SincronizacionReconexionesResponse>();
    }

    // --- Operarios y Roles ---
    public async Task<IReadOnlyList<OperarioListItemDto>> ListarOperariosAsync(
        bool? soloActivos = null,
        string? rol = null,
        string? buscar = null)
    {
        var qs = new List<string>();
        if (soloActivos.HasValue) qs.Add($"soloActivos={soloActivos.Value}");
        if (!string.IsNullOrWhiteSpace(rol)) qs.Add($"rol={Uri.EscapeDataString(rol)}");
        if (!string.IsNullOrWhiteSpace(buscar)) qs.Add($"buscar={Uri.EscapeDataString(buscar)}");

        var url = qs.Count == 0 ? "api/operarios" : $"api/operarios?{string.Join("&", qs)}";
        return await _http.GetFromJsonAsync<List<OperarioListItemDto>>(url) ?? [];
    }

    public async Task CrearOperarioAsync(CrearOperarioRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/operarios", request);
        await EnsureSuccessWithMessageAsync(resp);
    }

    public async Task ActualizarOperarioAsync(int personaId, ActualizarOperarioRequest request)
    {
        var resp = await _http.PutAsJsonAsync($"api/operarios/{personaId}", request);
        await EnsureSuccessWithMessageAsync(resp);
    }

    public async Task CambiarEstadoOperarioAsync(int personaId, bool activo)
    {
        var resp = await _http.PatchAsJsonAsync($"api/operarios/{personaId}/estado", new CambiarEstadoOperarioRequest(activo));
        await EnsureSuccessWithMessageAsync(resp);
    }

    // --- Parámetros Globales de Operación ---
    public async Task<IReadOnlyList<ParametroOperacionDto>> ListarParametrosAsync() =>
        await _http.GetFromJsonAsync<List<ParametroOperacionDto>>("api/configuracion") ?? [];

    public async Task ActualizarParametrosAsync(IReadOnlyList<ParametroUpdateItem> parametros)
    {
        var resp = await _http.PutAsJsonAsync("api/configuracion", new ActualizarParametrosRequest(parametros));
        await EnsureSuccessWithMessageAsync(resp);
    }

    // --- Mapa (~17,000 puntos) y Órdenes ---
    public async Task<IReadOnlyList<OrdenMapaPinDto>> ObtenerOrdenesMapaAsync(
        int? periodo = null,
        TipoOrden? tipoOrden = null,
        EstadoOrden? estado = null,
        int? zonaId = null,
        int? personaId = null)
    {
        var qs = new List<string>();
        if (periodo.HasValue) qs.Add($"periodo={periodo.Value}");
        if (tipoOrden.HasValue) qs.Add($"tipoOrden={(byte)tipoOrden.Value}");
        if (estado.HasValue) qs.Add($"estado={(byte)estado.Value}");
        if (zonaId.HasValue) qs.Add($"zonaId={zonaId.Value}");
        if (personaId.HasValue) qs.Add($"personaId={personaId.Value}");

        var url = qs.Count == 0 ? "api/ordenes/mapa" : $"api/ordenes/mapa?{string.Join("&", qs)}";
        return await _http.GetFromJsonAsync<List<OrdenMapaPinDto>>(url) ?? [];
    }

    // --- Zonas GeoJSON / GEOGRAPHY ---
    public async Task<IReadOnlyList<ZonaDto>> ListarZonasAsync() =>
        await _http.GetFromJsonAsync<List<ZonaDto>>("api/zonas") ?? [];

    public async Task<ZonaDto?> CrearZonaAsync(GuardarZonaRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/zonas", request);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<ZonaDto>();
    }

    public async Task<ZonaDto?> ActualizarZonaAsync(int zonaId, GuardarZonaRequest request)
    {
        var resp = await _http.PutAsJsonAsync($"api/zonas/{zonaId}", request);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<ZonaDto>();
    }

    public async Task EliminarZonaAsync(int zonaId)
    {
        var resp = await _http.DeleteAsync($"api/zonas/{zonaId}");
        await EnsureSuccessWithMessageAsync(resp);
    }

    public async Task<ResultadoAsignacionZonaDto?> AsignarOrdenesZonaAsync(int zonaId, int? personaId)
    {
        var resp = await _http.PostAsJsonAsync($"api/zonas/{zonaId}/asignar-ordenes", new AsignarZonaRequest(personaId));
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<ResultadoAsignacionZonaDto>();
    }

    public async Task<RutaZonaCalculadaDto?> CalcularRutaItineroZonaAsync(int zonaId)
    {
        var resp = await _http.PostAsync($"api/zonas/{zonaId}/calcular-ruta-itinero", null);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<RutaZonaCalculadaDto>();
    }

    // --- Tracking GPS en Vivo ---
    public async Task<IReadOnlyList<OperarioUbicacionEnVivoDto>> ObtenerOperariosActivosTrackingAsync() =>
        await _http.GetFromJsonAsync<List<OperarioUbicacionEnVivoDto>>("api/tracking/operarios-activos") ?? [];

    // --- Reportes Operativos ---
    public async Task<ResumenOperativoDto?> ObtenerResumenAsync(int? periodo = null)
    {
        var url = periodo.HasValue ? $"api/reportes/resumen?periodo={periodo.Value}" : "api/reportes/resumen";
        return await _http.GetFromJsonAsync<ResumenOperativoDto>(url);
    }

    public async Task<IReadOnlyList<TiempoAtencionItemDto>> ObtenerTiemposAtencionAsync(int? periodo = null)
    {
        var url = periodo.HasValue ? $"api/reportes/tiempos-atencion?periodo={periodo.Value}" : "api/reportes/tiempos-atencion";
        return await _http.GetFromJsonAsync<List<TiempoAtencionItemDto>>(url) ?? [];
    }

    public async Task<IReadOnlyList<RutaItineroReporteDto>> ObtenerRutasItineroAsync() =>
        await _http.GetFromJsonAsync<List<RutaItineroReporteDto>>("api/reportes/rutas-itinero") ?? [];

    public async Task<IReadOnlyList<CorteEvitadoItemDto>> ObtenerCortesEvitadosAsync(int? periodo = null)
    {
        var url = periodo.HasValue ? $"api/reportes/cortes-evitados?periodo={periodo.Value}" : "api/reportes/cortes-evitados";
        return await _http.GetFromJsonAsync<List<CorteEvitadoItemDto>>(url) ?? [];
    }

    // --- Módulo de Simulación en Vivo (Modo Demo) ---
    public async Task<DemoEstadoDto?> ObtenerEstadoDemoAsync() =>
        await _http.GetFromJsonAsync<DemoEstadoDto>("api/demo/estado");

    public async Task<SembrarDemoResponse?> SembrarEscenarioDemoAsync(SembrarDemoRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/demo/sembrar-escenario", request);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<SembrarDemoResponse>();
    }

    public async Task<SimularPagoDemoResponse?> SimularPagoQrDemoAsync(long ordenId)
    {
        var resp = await _http.PostAsync($"api/demo/simular-pago-qr/{ordenId}", null);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<SimularPagoDemoResponse>();
    }

    public async Task<OrdenMovilDto?> InyectarReconexionDemoAsync(InyectarReconexionDemoRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/demo/inyectar-reconexion", request);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<OrdenMovilDto>();
    }

    public async Task<OperarioUbicacionEnVivoDto?> SimularGpsDemoAsync(SimularGpsDemoRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/demo/simular-gps", request);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<OperarioUbicacionEnVivoDto>();
    }

    public async Task<LimpiarDemoResponse?> LimpiarEscenarioDemoAsync()
    {
        var resp = await _http.PostAsync("api/demo/limpiar", null);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<LimpiarDemoResponse>();
    }

    // --- Simulación Entorno 10+10, Transición #11 y Telemetría 2s ---
    public async Task<UltimoGpsMovilDto?> ObtenerUltimoGpsMovilAsync()
    {
        var resp = await _http.GetAsync("api/simulacion/ultimo-gps-movil");
        if (!resp.IsSuccessStatusCode) return null;
        return await resp.Content.ReadFromJsonAsync<UltimoGpsMovilDto>();
    }

    public async Task<GenerarEntornoSimulacionResponse?> GenerarEntornoSimulacionAsync(
        GenerarEntornoSimulacionRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/simulacion/generar-entorno", request);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<GenerarEntornoSimulacionResponse>();
    }

    public async Task<TransicionarCorteResponse?> TransicionarCorteAReconexionAsync(
        TransicionarCorteRequest? request = null)
    {
        var resp = await _http.PostAsJsonAsync("api/simulacion/transicionar-corte", request ?? new TransicionarCorteRequest());
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<TransicionarCorteResponse>();
    }

    public async Task TickGpsSimulacionAsync(TickSimulacionGpsRequest request)
    {
        var resp = await _http.PostAsJsonAsync("api/simulacion/tick-gps", request);
        await EnsureSuccessWithMessageAsync(resp);
    }

    public async Task<LimpiarDemoResponse?> LimpiarSimulacionAsync()
    {
        var resp = await _http.PostAsync("api/simulacion/limpiar", null);
        await EnsureSuccessWithMessageAsync(resp);
        return await resp.Content.ReadFromJsonAsync<LimpiarDemoResponse>();
    }

    private static async Task EnsureSuccessWithMessageAsync(HttpResponseMessage resp)
    {
        if (resp.IsSuccessStatusCode)
        {
            return;
        }

        var body = await resp.Content.ReadAsStringAsync();
        throw new InvalidOperationException(string.IsNullOrWhiteSpace(body)
            ? $"Error HTTP {(int)resp.StatusCode} ({resp.ReasonPhrase})."
            : body);
    }
}
