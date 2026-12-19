function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function freezeDeep(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}

export function createCity(name = 'TRUE city') {
  return freezeDeep({
    name,
    districts: {},
    roles: {},
    activeVersions: {},
    history: []
  });
}

function mutableCity(city) {
  return clone(city);
}

export function addDistrict(city, id, data = {}) {
  if (!id) throw new Error('District id manquant');
  if (city.districts[id]) throw new Error('Un quartier existant ne peut pas être modifié');
  const next = mutableCity(city);
  next.districts[id] = freezeDeep({ id, createdAt: data.createdAt || new Date().toISOString(), ...clone(data) });
  next.history.push({ type: 'district-added', id, at: next.districts[id].createdAt });
  return freezeDeep(next);
}

export function registerRoleVersion(city, role, implementation) {
  if (!role) throw new Error('Rôle manquant');
  if (!implementation || typeof implementation.run !== 'function') throw new Error('Une version de rôle doit exposer run()');
  const next = mutableCity(city);
  const versions = next.roles[role]?.versions || [];
  const version = {
    number: versions.length + 1,
    role,
    implementation,
    status: 'candidate',
    createdAt: implementation.createdAt || new Date().toISOString()
  };
  next.roles[role] = { versions: [...versions, freezeDeep({ ...version, implementation: undefined })] };
  next[`__impl_${role}_${version.number}`] = implementation;
  next.history.push({ type: 'role-version-registered', role, version: version.number, at: version.createdAt });
  return next;
}

export function activateRoleVersion(city, role, versionNumber) {
  const versions = city.roles[role]?.versions || [];
  if (!versions.some((version) => version.number === versionNumber)) throw new Error('Version inconnue');
  const next = mutableCity(city);
  next.activeVersions[role] = versionNumber;
  next.history.push({ type: 'role-version-activated', role, version: versionNumber, at: new Date().toISOString() });
  return freezeDeep(next);
}

export function runRole(city, role, input, implementations = {}) {
  const active = city.activeVersions[role];
  if (!active) throw new Error('Aucune version active');
  const implementation = implementations[`${role}@${active}`];
  if (!implementation) throw new Error('Implementation active manquante');
  return implementation.run(input);
}

export function testAndActivateRole(city, role, versionNumber, implementations = {}, testInput = {}) {
  const candidate = implementations[`${role}@${versionNumber}`];
  if (!candidate) throw new Error('Implementation candidate manquante');
  try {
    candidate.run(testInput);
    return {
      city: activateRoleVersion(city, role, versionNumber),
      activated: true,
      rolledBack: false
    };
  } catch (error) {
    return {
      city,
      activated: false,
      rolledBack: Boolean(city.activeVersions[role]),
      error: error.message
    };
  }
}

export function impoundRole(city, role, reason = 'incident') {
  const next = mutableCity(city);
  delete next.activeVersions[role];
  next.history.push({ type: 'role-impounded', role, reason, at: new Date().toISOString() });
  return freezeDeep(next);
}
