import { dispatch } from '../../api/dispatchClient.js'
const invoke = (method, request) => dispatch('MallDealer', 'Mini.DeviceAuthController', method, request, { anonymous: true, authStrategy: 'passive' })
export const deviceAuthApi = {
  beginEnrollment: value => invoke('BeginEnrollment', {
    InstallationId: value.installationId, PublicKeySpki: value.publicKeySpki,
    DeviceName: value.deviceName || value.model, Manufacturer: value.manufacturer,
    Model: value.model, ReportedSerial: value.serialNumber || '',
  }),
  getChallenge: ({ deviceId = '0', installationId, purpose, sessionId }) => invoke('GetChallenge', {
    DeviceId: deviceId, InstallationId: installationId, Purpose: purpose, SessionId: sessionId,
  }),
  exchange: proof => invoke('ExchangeToken', proof),
  completeLogout: proof => invoke('CompleteLogout', proof),
}

export function logoutCurrentSession(token) { return dispatch('MallDealer', 'Mini.LoginController', 'Logout', {}, { authStrategy: 'passive', header: { Authorization: 'Bearer ' + token } }) }
