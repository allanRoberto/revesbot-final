from __future__ import annotations

from fastapi.testclient import TestClient

from api.minimal_main import app


def test_minimal_api_exposes_only_expected_functional_routes() -> None:
    paths = {route.path for route in app.routes}

    assert paths == {
        "/api/roulettes-list",
        "/contagem-casas",
        "/analise-similaridade-contextual",
        "/ranking-similaridade-contextual",
        "/api/ranking-similaridade-contextual",
        "/ranking-similaridade-pares",
        "/api/ranking-similaridade-pares",
        "/jev",
        "/api/jev/historico",
        "/api/jev/analisar",
        "/api/jev/backtest/iniciar",
        "/api/jev/backtest/proximo",
        "/api/jev/backtest/{backtest_id}",
        "/api/jev/ranking",
        "/api/jev/avaliar",
        "/api/triple-context-ranking",
        "/ranking-trios",
        "/backtest-trios",
        "/api/triple-context-backtest",
        "/patterns/triple-context-live",
        "/api/patterns/triple-context-live",
        "/history-detailed/{slug}",
        "/history/{slug}",
        "/history-app/{slug}",
        "/history-context/{slug}",
        "/ws",
        "/webhooks/pixgo",
        "/patterns/behavior-lab",
        "/api/patterns/behavior-lab/live",
        "/api/patterns/behavior-lab/signals",
        "/api/patterns/behavior-lab/health",
        "/api/patterns/behavior-lab/backtest",
        "/patterns/{pattern_key}",
        "/api/patterns",
        "/api/patterns/{pattern_key}/dashboard",
        "/api/patterns/{pattern_key}/signals",
        "/api/patterns/{pattern_key}/simulation",
        "/static",
    }
    assert app.docs_url is None
    assert app.redoc_url is None
    assert app.openapi_url is None


def test_contextual_similarity_page_is_available_in_minimal_api() -> None:
    response = TestClient(app).get("/analise-similaridade-contextual")

    assert response.status_code == 200
    assert "Similaridade contextual" in response.text
    assert 'src="/static/js/pages/contextual-similarity.js?v=20261108-posterior-order"' in response.text
    assert 'href="/static/css/pages/contextual-similarity.css?v=20261108-signal-thermometer"' in response.text


def test_history_html_uses_external_assets_and_docs_are_disabled() -> None:
    client = TestClient(app)
    response = client.get(
        "/history/pragmatic-auto-roulette",
        headers={"Accept": "text/html"},
    )

    assert response.status_code == 200
    assert '<script type="module" src="/static/js/pages/history.js?v=' in response.text
    assert 'id="grid-columns"' in response.text
    assert "Números por linha" in response.text
    assert 'id="history-settings"' in response.text
    assert 'id="roulette-picker"' in response.text
    assert 'id="roulette-picker-open"' in response.text
    assert 'id="roulette-select"' not in response.text
    assert 'id="socket-toggle-icon"' in response.text
    assert 'id="number-context-panel"' in response.text
    assert 'href="/static/css/components/roulette-selection-panel.css?v=' in response.text
    assert 'id="roulette-selection-open"' in response.text
    assert 'id="roulette-selection-panel"' in response.text
    assert 'data-widget-id="number-selector"' in response.text
    assert 'id="roulette-racetrack-picker"' in response.text
    assert 'id="roulette-felt-picker"' in response.text
    assert "Números atrás" in response.text
    assert "Números à frente" in response.text
    assert 'id="context-summary"' not in response.text
    assert 'id="context-occurrences"' not in response.text
    assert "<style" not in response.text
    assert client.get("/docs").status_code == 404


def test_triple_ranking_page_uses_versioned_external_assets_without_mongo() -> None:
    client = TestClient(app)
    response = client.get("/ranking-trios")

    assert response.status_code == 200
    assert 'href="/static/css/triple_context_ranking.css?v=' in response.text
    assert 'src="/static/js/pages/triple-context-ranking.js?v=' in response.text
    assert "{{ asset_version }}" not in response.text
    assert "<style" not in response.text
