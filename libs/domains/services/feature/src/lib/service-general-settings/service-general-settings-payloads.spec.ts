import { type Container } from '@qovery/domains/services/data-access'
import {
  applicationFactoryMock,
  containerFactoryMock,
  gitContainerFactoryMock,
  imageApplicationFactoryMock,
} from '@qovery/shared/factories'
import { type ApplicationGeneralData } from '@qovery/shared/interfaces'
import { getServiceGeneralDefaultValues } from './service-general-default-values'
import {
  handleContainerSubmit,
  handleGitApplicationSubmit,
  isImageSourceEdited,
} from './service-general-settings-payloads'

const toWire = (payload: object) => JSON.parse(JSON.stringify(payload))

describe('handleGitApplicationSubmit', () => {
  const data: ApplicationGeneralData = {
    name: 'api',
    description: 'API service',
    serviceType: 'APPLICATION',
    auto_deploy: false,
    image_entry_point: '/bin/sh',
    cmd_arguments: 'serve --port 80',
  }

  describe('Git application', () => {
    const application = applicationFactoryMock(1)[0]

    it('updates Git settings through the flat fields and omits the stored source', () => {
      const applicationWithGitSource = { ...application, source: gitContainerFactoryMock(1)[0].source }
      const gitSettings: ApplicationGeneralData = {
        name: application.name,
        serviceType: 'APPLICATION',
        auto_deploy: true,
        branch: 'release',
      }

      const payload = toWire(handleGitApplicationSubmit(gitSettings, applicationWithGitSource, [], []))

      expect(payload.git_repository.branch).toBe('release')
      expect(payload).not.toHaveProperty('source')
    })

    const gitData: ApplicationGeneralData = {
      ...data,
      auto_deploy: true,
      build_mode: 'DOCKER',
      dockerfile_path: 'Dockerfile.prod',
      docker_target_build_stage: 'runtime',
      provider: 'GITLAB',
      branch: 'release',
      root_path: '/api',
      git_token_id: 'token-id',
    }

    it('should send the Git fields from the form', () => {
      const payload = toWire(handleGitApplicationSubmit(gitData, application, [], []))

      expect(payload).toMatchObject({
        name: 'api',
        description: 'API service',
        auto_deploy: true,
        build_mode: 'DOCKER',
        dockerfile_path: 'Dockerfile.prod',
        docker_target_build_stage: 'runtime',
        git_repository: {
          provider: 'GITLAB',
          url: application.git_repository?.url,
          branch: 'release',
          root_path: '/api',
          git_token_id: 'token-id',
        },
        entrypoint: '/bin/sh',
        arguments: ['serve', '--port', '80'],
      })
    })

    it('should not send back the source returned by the API', () => {
      const source = {
        git_repository: {
          provider: 'GITHUB' as const,
          owner: 'qovery',
          name: 'qovery/console',
          url: 'https://github.com/qovery/console.git',
          branch: 'main',
          root_path: '/',
          dockerfile_path: 'Dockerfile',
        },
      }

      const payload = toWire(handleGitApplicationSubmit(gitData, { ...application, source }, [], []))

      expect(payload).not.toHaveProperty('source')
      expect(payload.git_repository.branch).toBe('release')
    })

    it('should not prefill image fields', () => {
      const defaultValues = getServiceGeneralDefaultValues(application)

      expect(defaultValues).not.toHaveProperty('registry')
      expect(defaultValues).not.toHaveProperty('image_name')
      expect(defaultValues).not.toHaveProperty('image_tag')
    })
  })

  describe('image application', () => {
    const application = imageApplicationFactoryMock(1)[0]
    const storedImage = { registry: 'registry-id', image_name: 'qovery/console', image_tag: '1.4.2' }

    it('should prefill the form with the stored registry, image and tag', () => {
      expect(getServiceGeneralDefaultValues(application)).toMatchObject(storedImage)
    })

    it('should keep the stored source and send no Git field when the image is not edited', () => {
      const payload = toWire(handleGitApplicationSubmit({ ...data, ...storedImage }, application, [], []))

      expect(payload).toMatchObject({
        name: 'api',
        description: 'API service',
        auto_deploy: false,
        entrypoint: '/bin/sh',
        arguments: ['serve', '--port', '80'],
      })
      expect(payload).not.toHaveProperty('source')
      expect(payload).not.toHaveProperty('git_repository')
      expect(payload).not.toHaveProperty('build_mode')
      expect(payload).not.toHaveProperty('dockerfile_path')
      expect(payload).not.toHaveProperty('docker_target_build_stage')
      expect(payload).not.toHaveProperty('build_settings')
    })

    it.each([
      ['registry', { registry: 'other-registry-id' }],
      ['image name', { image_name: 'qovery/api' }],
      ['tag', { image_tag: '1.5.0' }],
    ])('should send the image source when the %s is edited', (_, change) => {
      const image = { ...storedImage, ...change }

      const payload = toWire(handleGitApplicationSubmit({ ...data, ...image }, application, [], [], true))

      expect(payload.source).toEqual({
        image: { registry_id: image.registry, image_name: image.image_name, tag: image.image_tag },
      })
      expect(payload).not.toHaveProperty('git_repository')
      expect(payload).not.toHaveProperty('build_mode')
      expect(payload).not.toHaveProperty('dockerfile_path')
    })

    it('should not send back the image the form opened with when the service moved to another tag', () => {
      const refreshedApplication = {
        ...application,
        source: { image: { ...application.source.image, tag: '1.5.0' } },
      }

      const payload = toWire(
        handleGitApplicationSubmit(
          { ...data, ...storedImage, description: 'Edited while the service refreshed' },
          refreshedApplication,
          [],
          []
        )
      )

      expect(payload.description).toBe('Edited while the service refreshed')
      expect(payload).not.toHaveProperty('source')
    })

    it('should send the edited image even when it matches the stored one', () => {
      const payload = toWire(handleGitApplicationSubmit({ ...data, ...storedImage }, application, [], [], true))

      expect(payload.source).toEqual({
        image: { registry_id: 'registry-id', image_name: 'qovery/console', tag: '1.4.2' },
      })
    })

    describe('isImageSourceEdited', () => {
      const initialValues = getServiceGeneralDefaultValues(application)

      it('should be false when the registry, image and tag are the ones the form opened with', () => {
        expect(isImageSourceEdited({ ...data, ...storedImage }, initialValues)).toBe(false)
      })

      it.each([
        ['registry', { registry: 'other-registry-id' }],
        ['image name', { image_name: 'qovery/api' }],
        ['tag', { image_tag: '1.5.0' }],
      ])('should be true when the %s differs from the one the form opened with', (_, change) => {
        expect(isImageSourceEdited({ ...data, ...storedImage, ...change }, initialValues)).toBe(true)
      })

      it('should ignore the other fields', () => {
        expect(isImageSourceEdited({ ...data, ...storedImage, description: 'Other' }, initialValues)).toBe(false)
      })
    })

    it('should not send Git fields when the API returns them empty', () => {
      const payload = toWire(
        handleGitApplicationSubmit(
          { ...data, ...storedImage },
          { ...application, build_mode: undefined, git_repository: undefined },
          [],
          []
        )
      )

      expect(payload).not.toHaveProperty('git_repository')
      expect(payload).not.toHaveProperty('source')
    })
  })
})

describe('handleContainerSubmit', () => {
  const data: ApplicationGeneralData = {
    name: 'api',
    description: 'API service',
    serviceType: 'CONTAINER',
    auto_deploy: true,
    registry: 'registry-id',
    image_name: 'qovery/api',
    image_tag: 'v2',
    image_entry_point: '/bin/sh',
    cmd_arguments: '',
  }

  it('should send the form image fields and no source for an image container', () => {
    const container = {
      ...containerFactoryMock(1)[0],
      source: {
        image: {
          image_name: 'qovery/api',
          tag: 'v1',
          registry: { id: 'registry-id', name: 'docker hub', url: 'https://docker.io', kind: 'DOCKER_HUB' as const },
        },
      },
    }

    const payload = toWire(handleContainerSubmit(data, container, [], []))

    expect(payload).toMatchObject({
      name: 'api',
      registry_id: 'registry-id',
      image_name: 'qovery/api',
      tag: 'v2',
      auto_deploy: true,
    })
    expect(payload).not.toHaveProperty('source')
  })

  it('should send the form auto-deploy and the stored auto-preview but no flat image fields and no source for a Git container', () => {
    const container = { ...gitContainerFactoryMock(1)[0], auto_deploy: false, auto_preview: true }

    const payload = toWire(handleContainerSubmit(data, container, [], []))

    expect(payload).toMatchObject({
      name: 'api',
      description: 'API service',
      entrypoint: '/bin/sh',
      auto_deploy: true,
      auto_preview: true,
    })
    expect(payload).not.toHaveProperty('registry_id')
    expect(payload).not.toHaveProperty('image_name')
    expect(payload).not.toHaveProperty('tag')
    expect(payload).not.toHaveProperty('source')
    expect(payload).not.toHaveProperty('build_settings')
  })

  describe('full request', () => {
    const formData: ApplicationGeneralData = {
      ...data,
      icon_uri: 'app://qovery-console/container',
      cmd_arguments: 'serve --port 80',
      labels_groups: ['label-group-1'],
      annotations_groups: ['annotation-group-1'],
    }
    const labelsGroup = { id: 'label-group-1', created_at: '2026-01-01T00:00:00Z', name: 'team', labels: [] }
    const annotationsGroup = {
      id: 'annotation-group-1',
      created_at: '2026-01-01T00:00:00Z',
      name: 'owner',
      annotations: [],
      scopes: [],
    }
    const labelsGroups = [labelsGroup, { ...labelsGroup, id: 'label-group-2' }]
    const annotationsGroups = [annotationsGroup, { ...annotationsGroup, id: 'annotation-group-2' }]
    const autoscaling = {
      id: 'autoscaling-id',
      created_at: '2026-01-01T00:00:00Z',
      service_id: 'service-id',
      mode: 'KEDA' as const,
      polling_interval_seconds: 30,
      cooldown_period_seconds: 300,
      scalers: [
        {
          id: 'scaler-id',
          created_at: '2026-01-01T00:00:00Z',
          scaler_type: 'cpu',
          enabled: true,
          role: 'PRIMARY' as const,
          config_yaml: 'value: "60"',
        },
      ],
    }

    const expectedRequest = (container: Container) => ({
      serviceType: 'CONTAINER',
      name: 'api',
      description: 'API service',
      icon_uri: 'app://qovery-console/container',
      storage: container.storage,
      ports: container.ports,
      cpu: 1000,
      gpu: 0,
      memory: 1024,
      min_running_instances: 1,
      max_running_instances: 3,
      arguments: ['serve', '--port', '80'],
      entrypoint: '/bin/sh',
      healthchecks: {},
      cpu_architecture: 'ARM64',
      ephemeral_storage_in_gib: 20,
      annotations_groups: [annotationsGroup],
      labels_groups: [labelsGroup],
      autoscaling: {
        mode: 'KEDA',
        polling_interval_seconds: 30,
        cooldown_period_seconds: 300,
        scalers: [{ id: 'scaler-id', scaler_type: 'cpu', enabled: true, role: 'PRIMARY', config_yaml: 'value: "60"' }],
      },
    })

    const storedFields = { cpu_architecture: 'ARM64' as const, ephemeral_storage_in_gib: 20, autoscaling }

    it('should send the stored service fields with the form fields for an image container', () => {
      const container = { ...containerFactoryMock(1)[0], ...storedFields }

      const payload = toWire(handleContainerSubmit(formData, container, labelsGroups, annotationsGroups))

      expect(payload).toEqual({
        ...expectedRequest(container),
        registry_id: 'registry-id',
        image_name: 'qovery/api',
        tag: 'v2',
        auto_deploy: true,
        auto_preview: false,
      })
    })

    it('should send the stored service fields with the form fields for a Git container', () => {
      const container = { ...gitContainerFactoryMock(1)[0], ...storedFields }

      const payload = toWire(handleContainerSubmit(formData, container, labelsGroups, annotationsGroups))

      expect(payload).toEqual({
        ...expectedRequest(container),
        auto_deploy: true,
        auto_preview: false,
      })
    })
  })
})
