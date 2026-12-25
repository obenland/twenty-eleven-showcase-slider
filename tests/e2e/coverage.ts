import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BrowserContext } from '@playwright/test';
import { createCoverageMap, type CoverageMap } from 'istanbul-lib-coverage';
import { createInstrumenter } from 'istanbul-lib-instrument';

const SOURCE = resolve( 'js/twenty-eleven-showcase-slider.js' );

/**
 * Serves the readable script with counters in it, whichever version the site asks for.
 *
 * @param context Browser context whose pages should count what they run.
 */
export async function countCoverage( context: BrowserContext ): Promise< void > {
	const body = createInstrumenter().instrumentSync(
		readFileSync( SOURCE, 'utf8' ),
		SOURCE
	);

	await context.route( /\/twenty-eleven-showcase-slider(\.min)?\.js/, ( route ) =>
		route.fulfill( { body, contentType: 'text/javascript' } )
	);
}

/**
 * Adds what the open pages of a browser context ran to the coverage map.
 *
 * @param context Browser context to read.
 * @param map     Coverage map to add to.
 */
export async function collectCoverage(
	context: BrowserContext,
	map: CoverageMap
): Promise< void > {
	for ( const page of context.pages() ) {
		map.merge(
			await page.evaluate( () => ( window as any ).__coverage__ ?? {} )
		);
	}
}

/**
 * Prints the coverage and throws when any of it is below 100%.
 *
 * @param map Coverage map of the whole run.
 */
export function requireFullCoverage( map: CoverageMap ): void {
	const { statements, branches, functions, lines } = map.getCoverageSummary();
	const totals = { statements, branches, functions, lines };

	console.table( totals );

	if ( Object.values( totals ).some( ( { pct } ) => pct !== 100 ) ) {
		const missed = map.files().map( ( file ) => {
			const coverage = map.fileCoverageFor( file );
			return {
				lines: coverage.getUncoveredLines(),
				branches: coverage.getBranchCoverageByLine(),
			};
		} );
		throw new Error(
			`JavaScript coverage is below 100%: ${ JSON.stringify( missed ) }`
		);
	}
}

export { createCoverageMap, type CoverageMap };
