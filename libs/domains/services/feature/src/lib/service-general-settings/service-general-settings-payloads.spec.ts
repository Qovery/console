import { type Container } from '@qovery/domains/services/data-access'
import {
  applicationFactoryMock,
  containerFactoryMock,
  cronjobFactoryMock,
  gitContainerFactoryMock,
  imageApplicationFactoryMock,
  lifecycleJobFactoryMock,
} from '@qovery/shared/factories'
import { type ApplicationGeneralData, type JobGeneralData } from '@qovery/shared/interfaces'
import { getServiceGeneralDefaultValues } from './service-general-default-values'
import { getServiceSourceSwitch, getServiceSourceSwitchWarning } from './service-general-payload'
import {
  handleContainerSubmit,
  handleGitApplicationSubmit,
  handleJobSubmit,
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
    const imageData: ApplicationGeneralData = { ...data, serviceType: 'CONTAINER', ...storedImage }

    it('should prefill the form with the stored registry, image and tag', () => {
      expect(getServiceGeneralDefaultValues(application)).toMatchObject(storedImage)
    })

    it('should keep the stored source and send no Git field when the image is not edited', () => {
      const payload = toWire(handleGitApplicationSubmit(imageData, application, [], []))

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

      const payload = toWire(handleGitApplicationSubmit({ ...imageData, ...image }, application, [], [], true))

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
          { ...imageData, description: 'Edited while the service refreshed' },
          refreshedApplication,
          [],
          []
        )
      )

      expect(payload.description).toBe('Edited while the service refreshed')
      expect(payload).not.toHaveProperty('source')
    })

    it('should send the edited image even when it matches the stored one', () => {
      const payload = toWire(handleGitApplicationSubmit(imageData, application, [], [], true))

      expect(payload.source).toEqual({
        image: { registry_id: 'registry-id', image_name: 'qovery/console', tag: '1.4.2' },
      })
    })

    describe('isImageSourceEdited', () => {
      const initialValues = getServiceGeneralDefaultValues(application) as Partial<ApplicationGeneralData>

      it('should be false when the registry, image and tag are the ones the form opened with', () => {
        expect(isImageSourceEdited(imageData, initialValues)).toBe(false)
      })

      it.each([
        ['registry', { registry: 'other-registry-id' }],
        ['image name', { image_name: 'qovery/api' }],
        ['tag', { image_tag: '1.5.0' }],
      ])('should be true when the %s differs from the one the form opened with', (_, change) => {
        expect(isImageSourceEdited({ ...imageData, ...change }, initialValues)).toBe(true)
      })

      it('should ignore the other fields', () => {
        expect(isImageSourceEdited({ ...imageData, description: 'Other' }, initialValues)).toBe(false)
      })
    })

    it('should not send Git fields when the API returns them empty', () => {
      const payload = toWire(
        handleGitApplicationSubmit(
          imageData,
          { ...application, build_mode: undefined, git_repository: undefined },
          [],
          []
        )
      )

      expect(payload).not.toHaveProperty('git_repository')
      expect(payload).not.toHaveProperty('source')
    })

    it('should never send auto-deploy on, which the API refuses with an image source', () => {
      const payload = toWire(handleGitApplicationSubmit({ ...imageData, auto_deploy: true }, application, [], []))

      expect(payload.auto_deploy).toBe(false)
    })
  })

  describe('source switch', () => {
    const gitFields = ['git_repository', 'build_mode', 'dockerfile_path', 'docker_target_build_stage', 'build_settings']
    const without = (payload: Record<string, unknown>, keys: string[]) =>
      Object.fromEntries(Object.entries(payload).filter(([key]) => !keys.includes(key)))

    it('should select the stored source by default', () => {
      expect(getServiceGeneralDefaultValues(applicationFactoryMock(1)[0])).toMatchObject({ serviceType: 'APPLICATION' })
      expect(getServiceGeneralDefaultValues(imageApplicationFactoryMock(1)[0])).toMatchObject({
        serviceType: 'CONTAINER',
        build_mode: 'DOCKER',
      })
    })

    it('should send only the image source, with auto-deploy off, when a Git application switches to an image', () => {
      const application = {
        ...applicationFactoryMock(1)[0],
        auto_deploy: true,
        build_mode: 'DOCKER' as const,
        dockerfile_path: 'Dockerfile',
        build_settings: { timeout_max_sec: 1800 },
      }
      const gitData = { ...getServiceGeneralDefaultValues(application), ...data, auto_deploy: true }
      const kept = toWire(handleGitApplicationSubmit(gitData as ApplicationGeneralData, application, [], []))

      const payload = toWire(
        handleGitApplicationSubmit(
          {
            ...gitData,
            serviceType: 'CONTAINER',
            registry: 'registry-id',
            image_name: 'qovery/api',
            image_tag: '2.0.0',
          } as ApplicationGeneralData,
          application,
          [],
          []
        )
      )

      expect(payload.source).toEqual({ image: { registry_id: 'registry-id', image_name: 'qovery/api', tag: '2.0.0' } })
      expect(payload.auto_deploy).toBe(false)
      gitFields.forEach((field) => expect(payload).not.toHaveProperty(field))
      expect(without(payload, ['source', 'auto_deploy'])).toEqual(without(kept, [...gitFields, 'auto_deploy']))
    })

    it('should send only the Git source, with its Dockerfile, when an image application switches to Git', () => {
      const application = imageApplicationFactoryMock(1)[0]
      const imageData = { ...getServiceGeneralDefaultValues(application), ...data, serviceType: 'CONTAINER' }
      const kept = toWire(handleGitApplicationSubmit(imageData as ApplicationGeneralData, application, [], []))

      const payload = toWire(
        handleGitApplicationSubmit(
          {
            ...imageData,
            serviceType: 'APPLICATION',
            provider: 'GITLAB',
            git_repository: { url: 'https://gitlab.com/qovery/api.git', provider: 'GITLAB' },
            branch: 'main',
            root_path: '/api',
            git_token_id: 'token-id',
            dockerfile_path: 'Dockerfile.prod',
            docker_target_build_stage: 'runtime',
          } as ApplicationGeneralData,
          application,
          [],
          []
        )
      )

      expect(payload.source).toEqual({
        git_repository: {
          provider: 'GITLAB',
          url: 'https://gitlab.com/qovery/api.git',
          branch: 'main',
          root_path: '/api',
          git_token_id: 'token-id',
          dockerfile_path: 'Dockerfile.prod',
          docker_target_build_stage: 'runtime',
        },
      })
      gitFields.forEach((field) => expect(payload).not.toHaveProperty(field))
      expect(without(payload, ['source'])).toEqual(kept)
    })

    it('should never turn auto-deploy on with a switch to Git, even when the form still holds it on', () => {
      const application = imageApplicationFactoryMock(1)[0]
      const staleData = {
        ...getServiceGeneralDefaultValues(application),
        ...data,
        serviceType: 'APPLICATION',
        auto_deploy: true,
      }

      const payload = handleGitApplicationSubmit(staleData as ApplicationGeneralData, application, [], [])

      expect(payload.source).toHaveProperty('git_repository')
      expect(payload.auto_deploy).toBe(false)
    })

    it.each([
      ['a Git application', applicationFactoryMock(1)[0], 'APPLICATION', 'CONTAINER'],
      ['an image application', imageApplicationFactoryMock(1)[0], 'CONTAINER', 'APPLICATION'],
      ['a Git job', cronjobFactoryMock(1)[0], 'APPLICATION', 'CONTAINER'],
      ['an image job', cronjobFactoryMock(1, true)[0], 'CONTAINER', 'APPLICATION'],
    ] as const)('should detect a switch of %s', (_, service, stored, other) => {
      expect(getServiceSourceSwitch(service, { ...data, serviceType: stored })).toBeUndefined()
      expect(getServiceSourceSwitch(service, { ...data, serviceType: other })).toBe(other)
    })

    it('should warn about auto-deploy only when it is on, with the reason for an application going to an image', () => {
      const application = applicationFactoryMock(1)[0]
      const job = cronjobFactoryMock(1, true)[0]

      expect(getServiceSourceSwitchWarning({ ...application, auto_deploy: true }, 'CONTAINER')).toMatch(
        /^Auto-deploy is turned off: an application running a registry image/
      )
      expect(getServiceSourceSwitchWarning({ ...job, auto_deploy: true }, 'APPLICATION')).toMatch(
        /^Auto-deploy is turned off: turn it back on/
      )
      expect(getServiceSourceSwitchWarning({ ...application, auto_deploy: false }, 'CONTAINER')).toBeUndefined()
      expect(getServiceSourceSwitchWarning({ ...job, auto_deploy: false }, 'APPLICATION')).toBeUndefined()
    })

    it.each([
      ['an application', applicationFactoryMock(1)[0], 'CONTAINER'],
      ['a job', cronjobFactoryMock(1, true)[0], 'APPLICATION'],
    ] as const)('should warn that the preview environments of %s are turned off', (_, service, sourceSwitch) => {
      expect(getServiceSourceSwitchWarning({ ...service, auto_preview: true }, sourceSwitch)).toMatch(
        /^Preview environments are turned off for this service/
      )
      expect(
        getServiceSourceSwitchWarning({ ...service, auto_deploy: true, auto_preview: true }, sourceSwitch)
      ).toMatch(/^Auto-deploy is turned off.* Preview environments are turned off for this service/)
    })

    it('should never detect a switch on a container, whose source stays read-only', () => {
      const container = gitContainerFactoryMock(1)[0]

      expect(getServiceSourceSwitch(container, { ...data, serviceType: 'CONTAINER' })).toBeUndefined()
      expect(getServiceSourceSwitch(container, { ...data, serviceType: 'APPLICATION' })).toBeUndefined()
    })
  })
})

describe('handleJobSubmit', () => {
  const gitJob = cronjobFactoryMock(1)[0]
  const imageJob = cronjobFactoryMock(1, true)[0]
  const formData = (job: typeof gitJob, change: Partial<JobGeneralData> = {}) =>
    ({ name: job.name, description: '', ...getServiceGeneralDefaultValues(job), ...change }) as JobGeneralData
  const gitChoice: Partial<JobGeneralData> = {
    serviceType: 'APPLICATION',
    provider: 'GITHUB',
    git_repository: { url: 'https://github.com/Qovery/admin-ui.git' } as JobGeneralData['git_repository'],
    branch: 'develop',
    root_path: '/',
  }
  const without = (payload: Record<string, unknown>, keys: string[]) =>
    Object.fromEntries(Object.entries(payload).filter(([key]) => !keys.includes(key)))

  it('should select the stored source by default', () => {
    expect(getServiceGeneralDefaultValues(gitJob)).toMatchObject({ serviceType: 'APPLICATION' })
    expect(getServiceGeneralDefaultValues(imageJob)).toMatchObject({ serviceType: 'CONTAINER' })
  })

  it('should keep the Git source of a Git job', () => {
    const payload = toWire(handleJobSubmit(formData(gitJob, gitChoice), gitJob, [], []))

    expect(payload.source).toEqual({
      docker: {
        git_repository: {
          provider: 'GITHUB',
          url: 'https://github.com/Qovery/admin-ui.git',
          branch: 'develop',
          root_path: '/',
        },
        dockerfile_path: 'Dockerfile',
      },
    })
  })

  it('should keep the image source of an image job', () => {
    const payload = toWire(handleJobSubmit(formData(imageJob), imageJob, [], []))

    expect(payload.source).toEqual({ image: { registry_id: '0', image_name: 'nginx/nginx', tag: '1.0.0' } })
  })

  it('should send only the image source when a Git job switches to an image', () => {
    const kept = toWire(handleJobSubmit(formData(gitJob, gitChoice), gitJob, [], []))

    const payload = toWire(
      handleJobSubmit(
        formData(gitJob, {
          serviceType: 'CONTAINER',
          registry: 'registry-id',
          image_name: 'qovery/job',
          image_tag: '3',
        }),
        gitJob,
        [],
        []
      )
    )

    expect(payload.source).toEqual({ image: { registry_id: 'registry-id', image_name: 'qovery/job', tag: '3' } })
    expect(payload.auto_deploy).toBe(false)
    expect(without(payload, ['source', 'auto_deploy'])).toEqual(without(kept, ['source', 'auto_deploy']))
  })

  it.each([
    ['cron', imageJob],
    ['lifecycle', lifecycleJobFactoryMock(1, true)[0]],
  ])('should send only the Git source when an image %s job switches to Git', (_, job) => {
    const kept = toWire(handleJobSubmit(formData(job), job, [], []))

    const payload = toWire(
      handleJobSubmit(formData(job, { ...gitChoice, dockerfile_path: 'Dockerfile.job' }), job, [], [])
    )

    expect(payload.source).toEqual({
      docker: {
        git_repository: {
          provider: 'GITHUB',
          url: 'https://github.com/Qovery/admin-ui.git',
          branch: 'develop',
          root_path: '/',
        },
        dockerfile_path: 'Dockerfile.job',
      },
    })
    expect(payload.auto_deploy).toBe(false)
    expect(without(payload, ['source', 'auto_deploy'])).toEqual(without(kept, ['source', 'auto_deploy']))
  })

  it.each([
    ['a Git job', gitJob, { serviceType: 'CONTAINER' }],
    ['an image job', imageJob, gitChoice],
  ] as const)('should keep the triggers of %s with its source, and turn them off with a switch', (_, job, change) => {
    const triggerJob = { ...job, auto_deploy: true, auto_preview: true }

    expect(handleJobSubmit(formData(triggerJob), triggerJob, [], [])).toMatchObject({
      auto_deploy: true,
      auto_preview: true,
    })
    expect(handleJobSubmit(formData(triggerJob, change), triggerJob, [], [])).toMatchObject({
      auto_deploy: false,
      auto_preview: false,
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
