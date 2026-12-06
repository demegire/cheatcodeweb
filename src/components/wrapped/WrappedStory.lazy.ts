import dynamic from 'next/dynamic';

// The story (fonts, animation, YouTube glue) only loads when someone opens it.
const WrappedStory = dynamic(() => import('./WrappedStory'), { ssr: false });

export const preloadWrappedStory = () => {
  void import('./WrappedStory');
};

export default WrappedStory;
