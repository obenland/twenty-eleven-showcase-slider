<?php
/**
 * Template Name: Showcase Template
 *
 * @package Twenty Eleven Showcase Slider
 */

declare( strict_types = 1 );

get_header();
?>
<div class="featured-posts">
	<section class="featured-post" id="featured-post-1"><h2 class="entry-title">First story</h2></section>
	<section class="featured-post" id="featured-post-3"><h2 class="entry-title">Third story</h2></section>
	<nav class="feature-slider">
		<a href="#featured-post-1">Featuring: First story</a>
		<a href="#featured-post-2">Featuring: Second story</a>
		<a href="#featured-post-3" class="active">Featuring: Third story</a>
	</nav>
</div>
<?php
get_footer();
