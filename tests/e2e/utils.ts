import { execFileSync } from 'node:child_process';
import { test as base, expect, type Page } from '@playwright/test';
import {
	collectCoverage,
	countCoverage,
	createCoverageMap,
	requireFullCoverage,
	type CoverageMap,
} from './coverage';

/**
 * Titles of the sticky posts, in the order in which the showcase features them.
 */
export const TITLES = [
	'Quiet Mountains',
	'A City After Rain',
	'Morning at the Harbor',
];

/**
 * Runs a wp-cli command inside the wp-env container, returning its stdout.
 *
 * Each argument is passed through individually (no shell interpolation),
 * so titles / paths with spaces or quotes don't need escaping and an
 * unsanitised value can't smuggle additional shell commands.
 *
 * @param args Arguments to append after `wp` in the container.
 */
export function wp( args: string[] ): string {
	return execFileSync(
		'npx',
		[ '--no-install', 'wp-env', 'run', 'cli', 'wp', ...args ],
		{
			stdio: [ 'ignore', 'pipe', 'pipe' ],
			cwd: process.cwd(),
		}
	)
		.toString()
		.trim();
}

/**
 * Creates sticky posts and a page, and returns the address of the page.
 *
 * @param titles   Titles of the sticky posts.
 * @param template Page template.
 */
function createSite( titles: string[], template: string ): string {
	return wp( [
		'eval',
		`
		$sticky = array();
		foreach ( json_decode( '${ JSON.stringify( titles ) }' ) as $i => $title ) {
			$sticky[] = wp_insert_post( array(
				'post_title'   => $title,
				'post_content' => 'A featured story.',
				'post_status'  => 'publish',
				'post_date'    => gmdate( 'Y-m-d H:i:s', time() - HOUR_IN_SECONDS * ( $i + 1 ) ),
			) );
		}
		update_option( 'sticky_posts', $sticky );
		echo get_permalink( wp_insert_post( array(
			'post_title'  => 'Showcase',
			'post_type'   => 'page',
			'post_status' => 'publish',
			'meta_input'  => array( '_wp_page_template' => '${ template }' ),
		) ) );
		`,
	] );
}

/**
 * Deletes what `createSite` created and brings Twenty Eleven back.
 *
 * @param pageUrl Address of the page.
 */
function resetSite( pageUrl: string ): void {
	wp( [
		'eval',
		`
		foreach ( array( url_to_postid( '${ pageUrl }' ), ...get_option( 'sticky_posts' ) ) as $id ) {
			wp_delete_post( $id, true );
		}
		update_option( 'sticky_posts', array() );
		switch_theme( 'twentyeleven' );
		`,
	] );
}

type Options = {
	/** Titles of the sticky posts that the site has. */
	stickyPosts: string[];
	/** Template of the page at `pageUrl`. */
	template: string;
};

type Fixtures = {
	/** Address of a page that exists only during the test. */
	pageUrl: string;
};

/**
 * Test function that gives each test its own site content.
 *
 * With `COVERAGE` set, it also measures how much of the script the tests run.
 */
export const test = base.extend<
	Options & Fixtures,
	{ coverageMap: CoverageMap }
>( {
	stickyPosts: [ TITLES, { option: true } ],
	template: [ 'showcase.php', { option: true } ],

	pageUrl: async ( { stickyPosts, template }, use ) => {
		const pageUrl = createSite( stickyPosts, template );
		await use( pageUrl );
		resetSite( pageUrl );
	},

	coverageMap: [
		async ( {}, use ) => {
			const map = createCoverageMap();
			await use( map );
			if ( process.env.COVERAGE ) {
				requireFullCoverage( map );
			}
		},
		{ scope: 'worker' },
	],

	context: async ( { context, coverageMap }, use ) => {
		if ( process.env.COVERAGE ) {
			await countCoverage( context );
		}
		await use( context );
		if ( process.env.COVERAGE ) {
			await collectCoverage( context, coverageMap );
		}
	},
} );

/**
 * Reads which slides are highlighted and which posts visitors can see, once posts finished fading.
 *
 * Reads both in one go, so that the next slide can't come in between.
 *
 * @param page Page with the showcase.
 */
const readShowcase = ( page: Page ) =>
	page.evaluate( async () => {
		const posts = Array.from(
			document.querySelectorAll( '.featured-post' )
		);
		await Promise.allSettled(
			posts
				.flatMap( ( post ) => post.getAnimations() )
				.map( ( fade ) => fade.finished )
		);

		return {
			highlighted: Array.from(
				document.querySelectorAll( '.feature-slider a.active' ),
				( slide ) => slide.textContent!.trim()
			),
			shown: posts
				.filter( ( post ) => {
					const style = getComputedStyle( post );
					return (
						style.opacity === '1' && style.visibility === 'visible'
					);
				} )
				.map( ( post ) =>
					post
						.querySelector( '.entry-title' )!
						.textContent!.trim()
				),
		};
	} );

/**
 * Waits until the showcase features the given post, and no other one.
 *
 * @param page  Page with the showcase.
 * @param title Title of the post. Its slide is the highlighted one.
 * @param shown Titles of the posts that visitors can see.
 */
export async function expectFeatured(
	page: Page,
	title: string,
	shown: string[] = [ title ]
): Promise< void > {
	await expect
		.poll( () => readShowcase( page ), { timeout: 10_000 } )
		.toEqual( { highlighted: [ `Featuring: ${ title }` ], shown } );
}

/**
 * Checks that the showcase features the given post right now.
 *
 * Doesn't wait, because a carousel that should stand still would come around to the post again.
 *
 * @param page  Page with the showcase.
 * @param title Title of the post.
 */
export async function expectStillFeatured(
	page: Page,
	title: string
): Promise< void > {
	expect( await readShowcase( page ) ).toEqual( {
		highlighted: [ `Featuring: ${ title }` ],
		shown: [ title ],
	} );
}

/**
 * Waits for longer than the carousel takes to advance, timed by a second visitor's carousel.
 *
 * @param page    Page whose carousel should stand still in the meantime.
 * @param pageUrl Address of the showcase page.
 */
export async function waitForOtherVisitorsNextSlide(
	page: Page,
	pageUrl: string
): Promise< void > {
	const other = await page.context().newPage();
	await other.goto( pageUrl );
	await expectFeatured( other, TITLES[ 1 ] );
	await other.close();
}
