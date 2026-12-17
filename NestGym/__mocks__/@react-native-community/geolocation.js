// Native module is not linked in jest.
module.exports = {
  setRNConfiguration: () => {},
  requestAuthorization: (ok) => ok && ok(),
  getCurrentPosition: () => {},
  watchPosition: () => 0,
  clearWatch: () => {},
};
