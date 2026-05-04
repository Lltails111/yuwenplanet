// pages/my/my.js
const app = getApp()

Page({
  data: {
    backgroundImage: '/images/background-my.jpg',
    isLoggedIn: false,
    isGuest: false,
    hasUserInfo: false,
    userInfo: {
      nickName: '',
      avatarUrl: ''
    },
    wrongCount: 0,
    favoriteCount: 0,
    showBackToTop: false
  },

  onLoad() {
    this.loadData()
  },

  onShow() {
    this.loadData()
  },

  loadData() {
    this.loadUserInfo()
    this.loadStatistics()
  },

  // 加载用户信息
  async loadUserInfo() {
    const openid = app.globalData.openid
    const isGuest = app.globalData.isGuest || (openid && openid.startsWith('temp_'))
    
    // 同步游客状态
    if (!app.globalData.hasOwnProperty('isGuest')) {
      app.globalData.isGuest = isGuest
    }
    
    if (isGuest) {
      this.setData({
        isLoggedIn: false,
        isGuest: true,
        hasUserInfo: false,
        userInfo: {
          nickName: '游客模式',
          avatarUrl: '/images/icons/default-avatar.png'
        }
      })
      return
    }
    
    this.setData({
      isLoggedIn: true,
      isGuest: false
    })
    
    try {
      const db = wx.cloud.database()
      const res = await db.collection('users').where({
        _openid: openid
      }).get()
      
      if (res.data.length > 0) {
        const user = res.data[0]
        // 判断是否有完整的用户资料
        const hasUserInfo = !!(user.nickName && user.nickName !== '' && user.avatarUrl && user.avatarUrl !== '')
        
        const userInfo = {
          nickName: user.nickName || '微信用户',
          avatarUrl: user.avatarUrl || '/images/icons/default-avatar.png'
        }
        
        this.setData({
          userInfo: userInfo,
          hasUserInfo: hasUserInfo
        })
        
        // 同步到全局
        if (!app.globalData.userInfo) {
          app.globalData.userInfo = {}
        }
        app.globalData.userInfo.nickName = user.nickName
        app.globalData.userInfo.avatarUrl = user.avatarUrl
        app.globalData.userInfo.hasProfile = hasUserInfo
        app.globalData.hasUserInfo = hasUserInfo
        
        // 如果没有用户资料，显示授权引导
        if (!hasUserInfo) {
          this.showAuthGuide()
        }
      } else {
        // 用户不存在，创建新用户
        await this.createUserRecord(openid)
      }
    } catch (err) {
      console.error('获取用户信息失败', err)
      // 降级使用全局数据
      const globalUserInfo = app.globalData.userInfo
      if (globalUserInfo) {
        this.setData({
          userInfo: {
            nickName: globalUserInfo.nickName || '微信用户',
            avatarUrl: globalUserInfo.avatarUrl || '/images/icons/default-avatar.png'
          },
          hasUserInfo: globalUserInfo.hasProfile || false
        })
      }
    }
  },

  // 创建用户记录
  async createUserRecord(openid) {
    const db = wx.cloud.database()
    
    try {
      await db.collection('users').add({
        data: {
          _openid: openid,
          nickName: '',
          avatarUrl: '',
          grade: 0,
          points: 0,
          wrongCount: 0,
          favoriteCount: 0,
          createdAt: db.serverDate(),
          updatedAt: db.serverDate()
        }
      })
      
      this.setData({
        userInfo: {
          nickName: '微信用户',
          avatarUrl: '/images/icons/default-avatar.png'
        },
        hasUserInfo: false
      })
      
      this.showAuthGuide()
    } catch (err) {
      console.error('创建用户失败', err)
    }
  },

  // 显示授权引导
  showAuthGuide() {
    if (this.authGuideShown) return
    if (app.globalData.isGuest) return
    
    this.authGuideShown = true
    
    setTimeout(() => {
      wx.showModal({
        title: '完善资料',
        content: '设置头像和昵称，让学习更有归属感',
        confirmText: '去授权',
        cancelText: '稍后',
        confirmColor: '#ff9f4b',
        success: (res) => {
          this.authGuideShown = false
          if (res.confirm) {
            this.reAuthorize()
          }
        },
        fail: () => {
          this.authGuideShown = false
        }
      })
    }, 500)
  },

  // 加载统计数据
  loadStatistics() {
    const openid = app.globalData.openid
    const isGuest = app.globalData.isGuest || (openid && openid.startsWith('temp_'))
    
    if (isGuest) {
      this.setData({ wrongCount: 0, favoriteCount: 0 })
      return
    }
    
    const db = wx.cloud.database()
    
    db.collection('wrong_books').where({ _openid: openid }).count().then(res => {
      this.setData({ wrongCount: res.total })
    }).catch(() => {
      this.setData({ wrongCount: 0 })
    })
    
    db.collection('favorites').where({ _openid: openid }).count().then(res => {
      this.setData({ favoriteCount: res.total })
    }).catch(() => {
      this.setData({ favoriteCount: 0 })
    })
  },

  // 授权获取用户信息
  reAuthorize() {
    if (app.globalData.isGuest) {
      wx.showModal({
        title: '提示',
        content: '游客模式下无法保存资料，是否登录？',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm) {
            this.doLogin()
          }
        }
      })
      return
    }
    
    wx.getUserProfile({
      desc: '用于完善您的个人资料',
      success: (res) => {
        console.log('获取到微信用户信息:', res.userInfo)
        const { nickName, avatarUrl } = res.userInfo
        this.updateUserInfo(nickName, avatarUrl)
      },
      fail: (err) => {
        console.error('授权失败', err)
        wx.showToast({ title: '授权失败', icon: 'none' })
      }
    })
  },

  // 游客转正式登录
  doLogin() {
    wx.showLoading({ title: '登录中...' })
    
    wx.login({
      success: (res) => {
        if (res.code) {
          wx.cloud.callFunction({
            name: 'login',
            data: { code: res.code },
            success: (result) => {
              const { openid } = result.result
              this.finishLogin(openid)
            },
            fail: (err) => {
              wx.hideLoading()
              console.error('登录失败', err)
              wx.showToast({ title: '登录失败', icon: 'none' })
            }
          })
        } else {
          wx.hideLoading()
          wx.showToast({ title: '登录失败', icon: 'none' })
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  },

  // 完成登录
  async finishLogin(openid) {
    const db = wx.cloud.database()
    const guestGrade = app.globalData.userInfo?.grade
    
    try {
      // 检查用户是否存在
      const existing = await db.collection('users').where({ _openid: openid }).get()
      
      if (existing.data.length === 0) {
        // 创建新用户
        await db.collection('users').add({
          data: {
            _openid: openid,
            grade: guestGrade || 1,
            points: 0,
            nickName: '',
            avatarUrl: '',
            createdAt: db.serverDate(),
            updatedAt: db.serverDate()
          }
        })
      }
      
      // 更新全局
      app.globalData.openid = openid
      app.globalData.isGuest = false
      
      wx.setStorageSync('openid', openid)
      
      wx.hideLoading()
      
      // 显示授权弹窗获取微信信息
      wx.getUserProfile({
        desc: '用于完善您的个人资料',
        success: (profileRes) => {
          this.updateUserInfo(profileRes.userInfo.nickName, profileRes.userInfo.avatarUrl)
        },
        fail: () => {
          wx.showToast({ title: '登录成功', icon: 'success' })
          this.loadData()
        }
      })
    } catch (err) {
      wx.hideLoading()
      console.error('登录完成失败', err)
      wx.showToast({ title: '登录失败', icon: 'none' })
    }
  },

  // 更新用户信息到数据库
  async updateUserInfo(nickName, avatarUrl) {
    const db = wx.cloud.database()
    const openid = app.globalData.openid
    
    if (!openid || openid.startsWith('temp_')) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      return
    }
    
    wx.showLoading({ title: '保存中...' })
    
    try {
      // 查询用户
      const res = await db.collection('users').where({ _openid: openid }).get()
      
      if (res.data.length > 0) {
        // 更新现有用户
        await db.collection('users').doc(res.data[0]._id).update({
          data: {
            nickName: nickName,
            avatarUrl: avatarUrl,
            updatedAt: db.serverDate()
          }
        })
      } else {
        // 创建新用户
        await db.collection('users').add({
          data: {
            _openid: openid,
            nickName: nickName,
            avatarUrl: avatarUrl,
            grade: 1,
            points: 0,
            createdAt: db.serverDate(),
            updatedAt: db.serverDate()
          }
        })
      }
      
      // 更新全局变量
      const userInfo = {
        nickName: nickName,
        avatarUrl: avatarUrl,
        grade: app.globalData.userInfo?.grade || 1,
        points: app.globalData.userInfo?.points || 0,
        hasProfile: true
      }
      
      app.globalData.userInfo = userInfo
      app.globalData.hasUserInfo = true
      wx.setStorageSync('userInfo', userInfo)
      
      // 更新页面显示
      this.setData({
        userInfo: { nickName: nickName, avatarUrl: avatarUrl },
        hasUserInfo: true
      })
      
      wx.hideLoading()
      wx.showToast({ title: '更新成功', icon: 'success' })
      
    } catch (err) {
      wx.hideLoading()
      console.error('保存用户信息失败', err)
      wx.showToast({ title: '保存失败，请重试', icon: 'none' })
    }
  },

  // 跳转到错题本
  goToWrongBook() {
    if (app.globalData.isGuest) {
      wx.showModal({
        title: '提示',
        content: '游客模式下无法查看错题本，请登录后使用',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm) {
            this.doLogin()
          }
        }
      })
      return
    }
    wx.navigateTo({ url: '/packageUser/wrong-book/wrong-book' })
  },

  // 跳转到收藏
  goToFavorite() {
    if (app.globalData.isGuest) {
      wx.showModal({
        title: '提示',
        content: '游客模式下无法查看收藏，请登录后使用',
        confirmText: '去登录',
        success: (res) => {
          if (res.confirm) {
            this.doLogin()
          }
        }
      })
      return
    }
    wx.navigateTo({ url: '/packageOther/favorite/favorite' })
  },

  // 跳转到设置
  goToSetting() {
    wx.navigateTo({ url: '/packageOther/setting/setting' })
  },

  // 页面滚动
  onPageScroll(e) {
    this.setData({ showBackToTop: e.scrollTop > 300 })
  },

  // 分享
  onShareAppMessage() {
    return {
      title: '我的语文学习足迹',
      path: '/pages/my/my'
    }
  }
})