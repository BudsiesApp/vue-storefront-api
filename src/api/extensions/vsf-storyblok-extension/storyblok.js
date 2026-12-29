import StoryblokClient from 'storyblok-js-client'

export let storyblokClient
export let storyblokManagementClient

export function createDeliveryClient (config) {
  return new StoryblokClient({
    accessToken: config.storyblok.previewToken,
    cache: {
      type: 'none'
    }
  })
}

export function initStoryblokClients (config) {
  storyblokClient = createDeliveryClient(config)

  storyblokManagementClient = new StoryblokClient({
    oauthToken: config.storyblok.managementToken,
    cache: {
      type: 'none'
    }
  })
}
