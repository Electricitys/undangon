// For more information about this file see https://dove.feathersjs.com/guides/cli/service.test.html
import { describe, it } from 'mocha'
import assert from 'assert'
import { app } from '../../../src/app'
import { User, UserData } from '../../../src/client'
import { Id, Params } from '@feathersjs/feathers'
import knex from 'knex'
import knexConfig from '../../../knexfile'

const db = knex(knexConfig as any)

describe.only('users service', () => {
  const service = app.service('users')
  const userData: UserData = {
    username: 'test-1',
    email: 'user.test@example.com',
    password: 'changeme',
    roles: [{ name: 'user' }]
  }
  const patchUserData: User = {
    ...userData,
    name: 'test-2',
    email: 'user.test.2@example.com'
  }
  const adminData: UserData = {
    username: 'admin',
    email: 'admin@example.com',
    password: 'changeme'
  }

  let admin: User = null as any
  let params: Params = {} as any

  before(async () => {
    const res = await service.find({
      query: {
        username: 'admin',
        $include: [
          {
            relation: 'roles'
          }
        ]
      }
    })

    admin = res.data[0]
  })

  it.only('registered the service', async () => {
    assert.ok(service, 'Registered the service')
  })

  describe('basic CRUD', () => {
    let user: User = null as any
    it('create user', async () => {
      user = await service.create(userData)
      console.log('CRUD', user)
      assert.ok(user)
    })

    it('ready by ID', async () => {
      user = await service.get(user.id as string)

      assert.ok(user, 'User was exist')
      assert.strictEqual(user.is_deleted, null)
    })

    it('patch name and email', async () => {
      user = await service.patch(user.id as Id, {
        name: patchUserData.name,
        email: patchUserData.email
      })

      assert.equal(user.name, patchUserData.name)
      assert.equal(user.email, patchUserData.email)
    })

    it('soft-delete user', async () => {
      user = await service.remove(user.id as Id)

      assert.ok(user.deleted_at, 'Deleted time was recorded')
      assert.strictEqual(user.is_deleted, true, 'User was soft-deleted')
    })

    it('delete user', async () => {
      await service.remove(user.id as Id)

      const u = await service.get(user.id as string)

      assert.strictEqual(u, undefined, 'User was complete deleted')
    })
  })
})
