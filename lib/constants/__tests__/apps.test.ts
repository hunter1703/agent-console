import { describe, it, expect } from 'vitest'
import {
  getFriendlyAppInfo,
  getFriendlyAuthTypeLabel,
  getLookupPlaceholder,
  getSelectPlaceholder,
  isConnectorAppAsset,
  isConnectorAuthTypeAsset,
} from '../apps'

describe('apps branding and copy helpers', () => {
  it('maps technical app identifiers to friendly names and logos', () => {
    expect(getFriendlyAppInfo('gcalendar').name).toBe('Google Calendar')
    expect(getFriendlyAppInfo('gcalendar').logoId).toBe('gcalendar')
    expect(getFriendlyAppInfo('gmail').name).toBe('Gmail')
    expect(getFriendlyAppInfo('brave').name).toBe('Brave Search')
    expect(getFriendlyAppInfo('gdrive').name).toBe('Google Drive')
  })

  it('formats unknown app keys into readable title case', () => {
    const info = getFriendlyAppInfo('custom_crm_app')
    expect(info.name).toBe('Custom Crm App')
    expect(info.logoId).toBe('default')
  })

  it('provides plain-English placeholders for ConnectorApp and ConnectorAuthType', () => {
    expect(getLookupPlaceholder('ConnectorApp')).toBe('Choose an app...')
    expect(getLookupPlaceholder('ConnectorAuthType')).toBe('Choose how to sign in...')
    expect(getSelectPlaceholder('connectorapp')).toBe('Choose an app...')
    expect(getSelectPlaceholder('connectorauthtype')).toBe('Choose how to sign in...')
  })

  it('maps technical auth type identifiers to friendly copy', () => {
    expect(getFriendlyAuthTypeLabel('oauth2')).toBe('Sign in with your account')
    expect(getFriendlyAuthTypeLabel('api_key')).toBe('API key')
    expect(getFriendlyAuthTypeLabel('none')).toBe('No sign-in needed')
  })

  it('identifies ConnectorApp and ConnectorAuthType asset types', () => {
    expect(isConnectorAppAsset('ConnectorApp')).toBe(true)
    expect(isConnectorAuthTypeAsset('ConnectorAuthType')).toBe(true)
    expect(isConnectorAppAsset('Agent')).toBe(false)
  })
})
