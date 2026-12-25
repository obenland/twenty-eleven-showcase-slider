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

let container = '';

/**
 * Runs PHP code on the site, returning what it prints.
 *
 * Talks to the container directly. `wp-env run` takes longer, and asks wordpress.org
 * for the latest version each time, so it only looks up the container.
 *
 * @param code PHP code.
 */
function runPhp( code: string ): string {
	container ||= execFileSync(
		'node_modules/.bin/wp-env',
		[ 'run', 'cli', 'hostname' ],
		{ stdio: [ 'ignore', 'pipe', 'pipe' ] }
	)
		.toString()
		.trim();

	return execFileSync( 'docker', [ 'exec', container, 'wp', 'eval', code ], {
		stdio: [ 'ignore', 'pipe', 'pipe' ],
	} )
		.toString()
		.trim();
}

type Site = {
	/** Address of a page with the Showcase template. */
	showcaseUrl: string;
	/** Address of a page with the default template. */
	plainUrl: string;
	/** Posts that the showcase features, in order. */
	postIds: number[];
	/** The two pages above. */
	pageIds: number[];
	/** What the site looked like before the tests. */
	before: { theme: string; stickyPosts: number[] };
};

/**
 * Creates the posts and pages that all tests share.
 */
const createSite = (): Site =>
	JSON.parse(
		runPhp( `
			$site = array(
				'before' => array(
					'theme'       => get_stylesheet(),
					'stickyPosts' => get_option( 'sticky_posts' ),
				),
			);
			foreach ( json_decode( '${ JSON.stringify( TITLES ) }' ) as $i => $title ) {
				$site['postIds'][] = wp_insert_post( array(
					'post_title'   => $title,
					'post_content' => 'A featured story.',
					'post_status'  => 'publish',
					'post_date'    => gmdate( 'Y-m-d H:i:s', time() - HOUR_IN_SECONDS * ( $i + 1 ) ),
				) );
			}
			foreach ( array( 'showcaseUrl' => 'showcase.php', 'plainUrl' => 'default' ) as $key => $template ) {
				$page_id = wp_insert_post( array(
					'post_title'  => 'Showcase',
					'post_type'   => 'page',
					'post_status' => 'publish',
					'meta_input'  => array( '_wp_page_template' => $template ),
				) );
				$site['pageIds'][] = $page_id;
				$site[ $key ]      = get_permalink( $page_id );
			}
			update_option( 'sticky_posts', $site['postIds'] );
			switch_theme( 'twentyeleven' );
			echo wp_json_encode( $site );
		` )
	);

/**
 * Deletes what `createSite` created and leaves the site as it was, also after a failed test.
 *
 * @param site Posts, pages and earlier settings.
 */
const removeSite = ( { postIds, pageIds, before }: Site ) =>
	runPhp( `
		foreach ( array( ${ [ ...postIds, ...pageIds ] } ) as $id ) {
			wp_delete_post( $id, true );
		}
		update_option( 'sticky_posts', array( ${ before.stickyPosts } ) );
		switch_theme( '${ before.theme }' );
		activate_plugin( 'twenty-eleven-showcase-slider/twenty-eleven-showcase-slider.php' );
	` );

type Options = {
	/** Active theme. */
	theme: string;
	/** Number of sticky posts. */
	stickyPosts: number;
};

/**
 * Test function whose tests share their posts and pages.
 *
 * With `COVERAGE` set, it also measures how much of the script the tests run.
 */
export const test = base.extend<
	Options & { site: Site },
	{ sharedSite: Site; coverageMap: CoverageMap }
>( {
	theme: [ 'twentyeleven', { option: true } ],
	stickyPosts: [ TITLES.length, { option: true } ],

	sharedSite: [
		async ( {}, use ) => {
			const site = createSite();
			await use( site );
			removeSite( site );
		},
		{ scope: 'worker' },
	],

	site: async ( { sharedSite, theme, stickyPosts }, use ) => {
		const arrange = ( stylesheet: string, stickyIds: number[] ) =>
			runPhp( `
				switch_theme( '${ stylesheet }' );
				update_option( 'sticky_posts', array( ${ stickyIds } ) );
			` );
		const { postIds } = sharedSite;
		const isChanged =
			theme !== 'twentyeleven' || stickyPosts !== postIds.length;

		if ( isChanged ) {
			arrange( theme, postIds.slice( 0, stickyPosts ) );
		}
		await use( sharedSite );
		if ( isChanged ) {
			arrange( 'twentyeleven', postIds );
		}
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
 * Reads which slides are highlighted and which posts visitors can see, skipping any fade.
 *
 * Reads both in one go, so that the next slide can't come in between.
 *
 * @param page Page with the showcase.
 */
const readShowcase = ( page: Page ) =>
	page.evaluate( () => {
		const posts = Array.from(
			document.querySelectorAll( '.featured-post' )
		);
		posts
			.flatMap( ( post ) => post.getAnimations() )
			.forEach( ( fade ) => fade.finish() );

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
