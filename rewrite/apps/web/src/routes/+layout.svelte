<script lang="ts">
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();
</script>

{@render children()}

<style>
	:global(html, body) {
		margin: 0;
		height: 100%;
		background: #181a22;
		color: #eceef4;
		font-family: system-ui, -apple-system, sans-serif;
		overscroll-behavior: none;
	}
</style>
