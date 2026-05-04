// app.js - 完整修复登录授权逻辑
App({
  globalData: {
    openid: '',
    userInfo: null,
    hasUserInfo: false,
    isGuest: false  // 新增：明确标识游客状态
  },

  onLaunch() {
    // 初始化云开发
    wx.cloud.init({
      env: 'cloud1-8g81n1wm575b3e81',
      traceUser: true
    })
    
    // 启动登录流程
    this.initLogin()
  },

  // 初始化登录
  initLogin() {
    // 先检查本地缓存
    const cachedOpenid = wx.getStorageSync('openid')
    const cachedUserInfo = wx.getStorageSync('userInfo')
    
    if (cachedOpenid && cachedUserInfo) {
      // 已有缓存，直接使用
      this.globalData.openid = cachedOpenid
      this.globalData.userInfo = cachedUserInfo
      this.globalData.hasUserInfo = !!cachedUserInfo.nickName && !!cachedUserInfo.avatarUrl
      this.globalData.isGuest = cachedOpenid.startsWith('temp_')
      
      // 游客模式下恢复年级
      if (this.globalData.isGuest && !cachedUserInfo.grade) {
        const guestGrade = wx.getStorageSync('guestGrade')
        if (guestGrade) {
          this.globalData.userInfo.grade = guestGrade
          wx.setStorageSync('userInfo', this.globalData.userInfo)
        }
      }
      
      this.checkGradeSelection()
    } else {
      // 无缓存，执行登录
      this.wxLogin()
    }
  },

  // 微信登录获取openid
  wxLogin() {
    wx.login({
      success: (res) => {
        if (res.code) {
          wx.cloud.callFunction({
            name: 'login',
            data: { code: res.code },
            success: (result) => {
              const { openid } = result.result
              this.globalData.openid = openid
              this.globalData.isGuest = false
              wx.setStorageSync('openid', openid)
              
              // 查询用户信息
              this.loadUserFromDB(openid)
            },
            fail: (err) => {
              console.error('云函数调用失败', err)
              this.fallbackLogin()
            }
          })
        } else {
          this.fallbackLogin()
        }
      },
      fail: () => {
        this.fallbackLogin()
      }
    })
  },

  // 从数据库加载用户信息
  loadUserFromDB(openid) {
    const db = wx.cloud.database()
    
    db.collection('users').where({
      _openid: openid
    }).get().then(res => {
      if (res.data.length > 0) {
        const user = res.data[0]
        const userInfo = {
          nickName: user.nickName || '微信用户',
          avatarUrl: user.avatarUrl || '',
          grade: user.grade || 0,
          points: user.points || 0,
          hasProfile: !!(user.nickName && user.avatarUrl)
        }
        
        this.globalData.userInfo = userInfo
        this.globalData.hasUserInfo = userInfo.hasProfile
        wx.setStorageSync('userInfo', userInfo)
        
        // 检查是否需要授权（有openid但没有用户信息）
        if (!userInfo.hasProfile) {
          this.checkAndShowAuthModal()
        } else {
          this.checkGradeSelection()
        }
      } else {
        // 新用户，创建记录但不弹窗（等年级选择后再弹窗）
        this.createNewUser(openid)
      }
    }).catch(err => {
      console.error('查询用户失败', err)
      this.fallbackLogin()
    })
  },

  // 创建新用户
  createNewUser(openid) {
    const db = wx.cloud.database()
    
    db.collection('users').add({
      data: {
        _openid: openid,
        nickName: '',
        avatarUrl: '',
        grade: 0,
        points: 0,
        createdAt: db.serverDate()
      }
    }).then(() => {
      this.globalData.userInfo = {
        nickName: '微信用户',
        avatarUrl: '',
        grade: 0,
        points: 0,
        hasProfile: false
      }
      this.globalData.hasUserInfo = false
      wx.setStorageSync('userInfo', this.globalData.userInfo)
      
      // 修复：新用户先跳转年级选择，等选择完成后再弹授权窗
      this.checkGradeSelection()
    }).catch(err => {
      console.error('创建用户失败', err)
      this.fallbackLogin()
    })
  },

  // 检查并显示授权弹窗（避免重复弹窗）
  checkAndShowAuthModal() {
    // 防止重复弹窗
    if (this.authModalShowing) return
    this.authModalShowing = true
    
    // 检查是否在年级选择页面
    const pages = getCurrentPages()
    const currentPage = pages[pages.length - 1]
    const isOnGradeSelect = currentPage && currentPage.route === 'pages/grade-select/grade-select'
    
    // 修复：延迟显示，避免与年级选择冲突
    setTimeout(() => {
      wx.showModal({
        title: '完善资料',
        content: '授权获取头像和昵称，让学习更有归属感～',
        confirmText: '立即授权',
        cancelText: '暂不授权',
        confirmColor: '#ff9f4b',
        success: (res) => {
          this.authModalShowing = false
          if (res.confirm) {
            this.getUserProfileAndSave()
          } else {
            // 用户拒绝，保持游客模式但保留已选择的年级
            this.globalData.hasUserInfo = false
            if (this.globalData.userInfo && this.globalData.userInfo.grade) {
              // 已选择年级，跳转首页
              this.navigateToHomeByGrade(this.globalData.userInfo.grade)
            }
          }
        },
        fail: () => {
          this.authModalShowing = false
        }
      })
    }, isOnGradeSelect ? 800 : 300)
  },

  // 获取用户信息并保存
  getUserProfileAndSave() {
    wx.getUserProfile({
      desc: '用于完善您的个人资料',
      success: (res) => {
        console.log('获取到的用户信息:', res.userInfo)
        const { nickName, avatarUrl } = res.userInfo
    
        this.saveUserInfoToDB(nickName, avatarUrl)
      },
      fail: (err) => {
        console.error('获取用户信息失败', err)
        wx.showToast({
          title: '授权失败，将继续使用默认信息',
          icon: 'none',
          duration: 2000
        })
        this.globalData.hasUserInfo = false
        this.checkGradeSelection()
      }
    })
  },

  // 保存用户信息到数据库
  async saveUserInfoToDB(nickName, avatarUrl) {
    const db = wx.cloud.database()
    const openid = this.globalData.openid
    
    wx.showLoading({ title: '保存中...' })
    
    try {
      const res = await db.collection('users').where({
        _openid: openid
      }).get()
      
      if (res.data.length > 0) {
        await db.collection('users').doc(res.data[0]._id).update({
          data: {
            nickName: nickName,
            avatarUrl: avatarUrl,
            updatedAt: db.serverDate()
          }
        })
      } else {
        await db.collection('users').add({
          data: {
            _openid: openid,
            nickName: nickName,
            avatarUrl: avatarUrl,
            grade: this.globalData.userInfo?.grade || 1,
            points: this.globalData.userInfo?.points || 0,
            createdAt: db.serverDate()
          }
        })
      }
      
      const userInfo = {
        ...this.globalData.userInfo,
        nickName: nickName,
        avatarUrl: avatarUrl,
        hasProfile: true
      }
      this.globalData.userInfo = userInfo
      this.globalData.hasUserInfo = true
      wx.setStorageSync('userInfo', userInfo)
      
      wx.hideLoading()
      wx.showToast({
        title: '资料更新成功',
        icon: 'success'
      })
      
      this.checkGradeSelection()
    } catch (err) {
      wx.hideLoading()
      console.error('保存失败', err)
      wx.showToast({
        title: '保存失败，请重试',
        icon: 'none'
      })
    }
  },

  // 降级登录（网络异常时使用游客模式）
  fallbackLogin() {
    // 检查是否有保存的游客ID
    let tempId = wx.getStorageSync('openid')
    if (!tempId || !tempId.startsWith('temp_')) {
      tempId = 'temp_' + Date.now()
    }
    
    // 恢复游客年级
    const guestGrade = wx.getStorageSync('guestGrade')
    
    this.globalData.openid = tempId
    this.globalData.isGuest = true
    this.globalData.userInfo = {
      nickName: '游客',
      avatarUrl: '',
      grade: guestGrade || 0,
      points: 0,
      hasProfile: false
    }
    this.globalData.hasUserInfo = false
    wx.setStorageSync('openid', tempId)
    wx.setStorageSync('userInfo', this.globalData.userInfo)
    
    wx.showToast({
      title: '当前为游客模式',
      icon: 'none',
      duration: 2000
    })
    
    this.checkGradeSelection()
  },

  // 检查年级选择
  checkGradeSelection() {
    const userInfo = this.globalData.userInfo
    const pages = getCurrentPages()
    const currentPage = pages[pages.length - 1]
    const currentRoute = currentPage ? currentPage.route : ''
    
    // 如果已经在年级选择页，不重复跳转
    if (currentRoute === 'pages/grade-select/grade-select') {
      return
    }
    
    // 没有年级信息，跳转年级选择
    if (userInfo && (!userInfo.grade || userInfo.grade === 0)) {
      setTimeout(() => {
        wx.redirectTo({
          url: '/pages/grade-select/grade-select',
          fail: () => {
            wx.reLaunch({ url: '/pages/grade-select/grade-select' })
          }
        })
      }, 100)
      return
    }
    
    // 有年级但没有用户资料，且不是游客模式，稍后弹窗授权
    if (userInfo && userInfo.grade && !userInfo.hasProfile && !this.globalData.isGuest) {
      // 延迟弹窗，避免干扰页面加载
      setTimeout(() => {
        this.checkAndShowAuthModal()
      }, 1000)
    }
  },

  // 跳转到首页
  navigateToHomeByGrade(grade) {
    wx.reLaunch({
      url: `/pages/home/home?grade=${grade}`
    })
  }
})