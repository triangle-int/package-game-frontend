<script lang="ts">
	import { onMount } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	// Bundle MapLibre's worker (and its shared chunk) so it loads from our own origin.
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import { latLngToCell, cellToBoundary, gridDisk } from 'h3-js';
	import { session, supabase } from '#lib/auth.ts';
	import { enablePush, isIOS, isStandalone, pushState, sendTestPush, type PushState } from '#lib/push.ts';

	// Spike settings. H3 resolution 9 cells are about 0.1 km² (roughly 175 m across).
	const H3_RES = 9;
	const STYLE = 'https://tiles.openfreemap.org/styles/dark';

	let mapEl: HTMLDivElement;
	let map: maplibregl.Map;
	let marker: maplibregl.Marker | null = null;
	let follow = true;

	let gps = $state<{ lat: number; lng: number; acc: number } | null>(null);
	let gpsError = $state<string | null>(null);
	let cell = $state<string | null>(null);

	let email = $state('');
	let code = $state('');
	let codeSent = $state(false);
	let busy = $state(false);
	let authError = $state<string | null>(null);

	let push = $state<PushState>('unsupported');
	let pushMsg = $state<string | null>(null);
	let showInstallHint = $state(false);

	function hexFeatures(center: string) {
		return {
			type: 'FeatureCollection' as const,
			features: gridDisk(center, 2).map((h) => ({
				type: 'Feature' as const,
				properties: { me: h === center ? 1 : 0 },
				geometry: {
					type: 'Polygon' as const,
					// h3 returns [lat, lng]; GeoJSON wants [lng, lat], ring closed.
					coordinates: [
						[...cellToBoundary(h), cellToBoundary(h)[0]].map(([la, ln]) => [ln, la])
					]
				}
			}))
		};
	}

	function onPosition(p: GeolocationPosition) {
		gpsError = null;
		gps = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) };
		const ll: [number, number] = [gps.lng, gps.lat];
		if (!map) return;
		if (!marker) {
			const el = document.createElement('div');
			el.className = 'me';
			marker = new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(map);
		} else marker.setLngLat(ll);

		const next = latLngToCell(gps.lat, gps.lng, H3_RES);
		if (next !== cell) {
			cell = next;
			(map.getSource('hexes') as maplibregl.GeoJSONSource | undefined)?.setData(hexFeatures(next));
		}
		if (follow) map.easeTo({ center: ll, zoom: Math.max(map.getZoom(), 15) });
	}

	function startGps() {
		if (!('geolocation' in navigator)) {
			gpsError = 'This browser has no geolocation.';
			return;
		}
		navigator.geolocation.watchPosition(onPosition, (e) => (gpsError = e.message), {
			enableHighAccuracy: true,
			maximumAge: 5000,
			timeout: 20000
		});
	}

	maplibregl.setWorkerUrl(workerUrl);

	onMount(() => {
		push = pushState();
		showInstallHint = isIOS() && !isStandalone();

		map = new maplibregl.Map({
			container: mapEl,
			style: STYLE,
			center: [74.6, 42.87],
			zoom: 12,
			attributionControl: { compact: true }
		});
		map.on('dragstart', () => (follow = false));
		map.on('load', () => {
			map.addSource('hexes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
			map.addLayer({
				id: 'hex-fill',
				type: 'fill',
				source: 'hexes',
				paint: {
					'fill-color': ['case', ['==', ['get', 'me'], 1], '#e6aa3c', '#5b8def'],
					'fill-opacity': ['case', ['==', ['get', 'me'], 1], 0.35, 0.08]
				}
			});
			map.addLayer({
				id: 'hex-line',
				type: 'line',
				source: 'hexes',
				paint: { 'line-color': '#8fa3c8', 'line-width': 1, 'line-opacity': 0.6 }
			});
			if (cell) (map.getSource('hexes') as maplibregl.GeoJSONSource).setData(hexFeatures(cell));
		});
		startGps();
		return () => map.remove();
	});

	function recenter() {
		follow = true;
		if (gps) map.easeTo({ center: [gps.lng, gps.lat], zoom: 16 });
	}

	async function sendCode() {
		busy = true;
		authError = null;
		const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
		busy = false;
		if (error) authError = error.message ?? 'Could not send code';
		else codeSent = true;
	}

	async function verify() {
		busy = true;
		authError = null;
		const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
		busy = false;
		if (error) authError = error.message ?? 'Wrong code';
	}

	async function signInApple() {
		await supabase.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: location.origin } });
	}

	async function turnOnPush() {
		pushMsg = null;
		try {
			push = await enablePush();
			if (push === 'granted') pushMsg = 'Notifications on.';
		} catch (e) {
			pushMsg = (e as Error).message;
		}
	}

	async function testPush() {
		pushMsg = null;
		try {
			await sendTestPush(10);
			pushMsg = 'Truck dispatched. Lock your phone; it arrives in 10 s.';
		} catch (e) {
			pushMsg = (e as Error).message;
		}
	}
</script>

<div class="map" bind:this={mapEl}></div>

<div class="hud">
	<div class="status">
		{#if gps}
			<span>📍 {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)} ±{gps.acc} m</span>
			<span class="cell">cell {cell}</span>
		{:else if gpsError}
			<span class="err">GPS: {gpsError}</span>
		{:else}
			<span>Waiting for GPS…</span>
		{/if}
	</div>
	<button class="round" onclick={recenter} aria-label="Center on me">◎</button>
</div>

<div class="sheet">
	{#if $session === undefined}
		<p>Loading…</p>
	{:else if !$session}
		<h2>Sign in</h2>
		{#if !codeSent}
			<form onsubmit={(e) => (e.preventDefault(), sendCode())}>
				<input type="email" placeholder="you@example.com" bind:value={email} required autocomplete="email" />
				<button disabled={busy}>Email me a code</button>
			</form>
			<button class="secondary" onclick={signInApple}>Sign in with Apple</button>
		{:else}
			<form onsubmit={(e) => (e.preventDefault(), verify())}>
				<input
					inputmode="numeric"
					autocomplete="one-time-code"
					placeholder="Code from the email"
					maxlength="10"
					bind:value={code}
					required
				/>
				<button disabled={busy}>Sign in</button>
			</form>
			<button class="link" onclick={() => (codeSent = false)}>Use another email</button>
		{/if}
		{#if authError}<p class="err">{authError}</p>{/if}
	{:else}
		<div class="row">
			<span>Signed in as <b>{$session.user.email}</b></span>
			<button class="link" onclick={() => supabase.auth.signOut()}>Sign out</button>
		</div>

		{#if push === 'needs-install' || showInstallHint}
			<p class="hint">
				To get notifications on iPhone, tap <b>Share</b> then <b>Add to Home Screen</b>, and open Package
				from there.
			</p>
		{/if}
		{#if push === 'default'}
			<button onclick={turnOnPush}>Turn on notifications</button>
		{:else if push === 'granted'}
			<button onclick={testPush}>Send a test truck (push in 10 s)</button>
		{:else if push === 'denied'}
			<p class="err">Notifications are blocked. Allow them in Settings for this app.</p>
		{:else if push === 'unsupported'}
			<p class="err">This browser doesn't support web push.</p>
		{/if}
		{#if pushMsg}<p>{pushMsg}</p>{/if}
	{/if}
</div>

<style>
	.map {
		position: fixed;
		inset: 0;
	}
	:global(.me) {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: #e6aa3c;
		border: 3px solid #fff;
		box-shadow: 0 0 0 6px rgba(230, 170, 60, 0.3);
	}
	.hud {
		position: fixed;
		top: calc(env(safe-area-inset-top) + 10px);
		left: 10px;
		right: 10px;
		display: flex;
		gap: 8px;
		align-items: flex-start;
	}
	.status {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		background: rgba(24, 26, 34, 0.85);
		padding: 8px 12px;
		border-radius: 12px;
		font-size: 13px;
	}
	.cell {
		opacity: 0.6;
		font-family: ui-monospace, monospace;
		font-size: 11px;
	}
	.round {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		padding: 0;
		font-size: 20px;
	}
	.sheet {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		background: #232633;
		border-radius: 18px 18px 0 0;
		padding: 16px 16px calc(env(safe-area-inset-bottom) + 16px);
		display: flex;
		flex-direction: column;
		gap: 10px;
		box-shadow: 0 -4px 24px rgba(0, 0, 0, 0.4);
	}
	h2 {
		margin: 0;
		font-size: 18px;
	}
	p {
		margin: 0;
		font-size: 14px;
	}
	form {
		display: flex;
		gap: 8px;
	}
	input {
		flex: 1;
		min-width: 0;
		font-size: 16px;
		padding: 12px;
		border-radius: 10px;
		border: 1px solid #3a3f52;
		background: #181a22;
		color: inherit;
	}
	button {
		font-size: 15px;
		padding: 12px 14px;
		border-radius: 10px;
		border: 0;
		background: #e6aa3c;
		color: #181a22;
		font-weight: 600;
	}
	button:disabled {
		opacity: 0.5;
	}
	.secondary {
		background: #eceef4;
	}
	.link {
		background: none;
		color: #8fa3c8;
		padding: 4px 0;
		font-weight: 400;
	}
	.row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 14px;
	}
	.hint {
		background: #2e3344;
		padding: 10px;
		border-radius: 10px;
	}
	.err {
		color: #ff8a80;
	}
</style>
